//! "Where is it": copies of a book, the bookcase layouts (templates and floors) and small settings.
//!
//! Layouts are stored as the JSON documents the layout editors produce. This module only needs a few
//! things from them: the `id` of every template/floor, the cell ids of each template, and the id and
//! `templateId` of each bookcase on a floor. Their full validation happens in the UI layer.

use rusqlite::{params, Row};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::{HashMap, HashSet};

use crate::{now_ms, Db, Error, Result};

const MAX_TEMPLATES: usize = 200;
const MAX_FLOORS: usize = 100;
const MAX_DOC_BYTES: usize = 1_000_000;
const MAX_COPIES_PER_BOOK: i64 = 99;
const MAX_NOTE_CHARS: usize = 500;
const MAX_ID_LEN: usize = 100;

/// One physical copy of a book, and where it stands (if anywhere).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BookCopy {
    pub uid: String,
    pub book_uid: String,
    /// `FloorItem.id` of the bookcase, and the template's cell id inside it. Both set or both empty.
    pub bookcase_uid: Option<String>,
    pub cell_uid: Option<String>,
    pub note: String,
    pub created_at: i64,
    pub updated_at: i64,
}

/// User-editable part of a copy.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct CopyInput {
    pub bookcase_uid: Option<String>,
    pub cell_uid: Option<String>,
    pub note: String,
}

/// All bookcase layouts, in display order. Each value is a `Template` / `Floor` JSON object.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct Layout {
    pub templates: Vec<Value>,
    pub floors: Vec<Value>,
}

fn row_to_copy(r: &Row) -> rusqlite::Result<BookCopy> {
    Ok(BookCopy {
        uid: r.get("uid")?,
        book_uid: r.get("book_uid")?,
        bookcase_uid: r.get("bookcase_uid")?,
        cell_uid: r.get("cell_uid")?,
        note: r.get("note")?,
        created_at: r.get("created_at")?,
        updated_at: r.get("updated_at")?,
    })
}

/// The `id` of a layout document: a non-empty string of at most 100 characters.
pub(crate) fn doc_id(v: &Value) -> Result<String> {
    match v.get("id").and_then(Value::as_str) {
        Some(id) if !id.is_empty() && id.chars().count() <= MAX_ID_LEN => Ok(id.to_string()),
        _ => Err(Error::Invalid("layout entry needs a non-empty string id".into())),
    }
}

/// Checks ids and sizes of a whole layout (not the full shape of each document).
pub(crate) fn check_layout(layout: &Layout) -> Result<()> {
    if layout.templates.len() > MAX_TEMPLATES || layout.floors.len() > MAX_FLOORS {
        return Err(Error::Invalid("too many bookcase types or floors".into()));
    }
    for (kind, docs) in [("template", &layout.templates), ("floor", &layout.floors)] {
        let mut seen = HashSet::new();
        for d in docs {
            if !d.is_object() {
                return Err(Error::Invalid(format!("{kind} must be an object")));
            }
            if d.to_string().len() > MAX_DOC_BYTES {
                return Err(Error::Invalid(format!("{kind} is too large")));
            }
            if !seen.insert(doc_id(d)?) {
                return Err(Error::Invalid(format!("repeated {kind} id")));
            }
        }
    }
    Ok(())
}

/// bookcase uid -> the cell uids it has (only bookcases whose type exists).
pub(crate) fn valid_cells(layout: &Layout) -> HashMap<String, HashSet<String>> {
    let mut per_template: HashMap<&str, HashSet<String>> = HashMap::new();
    for t in &layout.templates {
        let Some(id) = t.get("id").and_then(Value::as_str) else { continue };
        let cells = t
            .get("tiers")
            .and_then(Value::as_array)
            .into_iter()
            .flatten()
            .flat_map(|tier| tier.get("cells").and_then(Value::as_array).into_iter().flatten())
            .filter_map(|c| c.get("id").and_then(Value::as_str))
            .map(str::to_string)
            .collect();
        per_template.insert(id, cells);
    }
    let mut out = HashMap::new();
    for f in &layout.floors {
        for item in f.get("items").and_then(Value::as_array).into_iter().flatten() {
            let (Some(id), Some(tid)) = (item.get("id").and_then(Value::as_str), item.get("templateId").and_then(Value::as_str)) else {
                continue;
            };
            if let Some(cells) = per_template.get(tid) {
                out.insert(id.to_string(), cells.clone());
            }
        }
    }
    out
}

impl Db {
    /// Gives every book without any copy one unplaced copy. Cheap; run when a library is opened.
    pub(crate) fn ensure_copies(&self) -> Result<()> {
        self.conn.execute(
            "INSERT INTO copies (uid, book_uid, created_at, updated_at)
             SELECT lower(hex(randomblob(16))), b.uid, b.created_at, b.updated_at FROM books b
             WHERE NOT EXISTS (SELECT 1 FROM copies c WHERE c.book_uid = b.uid)",
            [],
        )?;
        Ok(())
    }

    // ----- layout ---------------------------------------------------------------------------

    pub fn get_layout(&self) -> Result<Layout> {
        let read = |table: &str| -> Result<Vec<Value>> {
            let mut stmt = self.conn.prepare(&format!("SELECT doc FROM {table} ORDER BY position, uid"))?;
            let rows = stmt.query_map([], |r| r.get::<_, String>(0))?;
            let mut out = Vec::new();
            for doc in rows {
                out.push(serde_json::from_str(&doc?).map_err(|e| Error::Invalid(format!("stored layout is damaged: {e}")))?);
            }
            Ok(out)
        };
        Ok(Layout { templates: read("templates")?, floors: read("floors")? })
    }

    /// Replaces the whole layout. Copies whose place no longer exists (bookcase or cell removed, or
    /// the bookcase's type changed) lose their place; the number of such copies is returned.
    pub fn save_layout(&self, layout: &Layout) -> Result<usize> {
        check_layout(layout)?;
        self.atomically(|| {
            self.write_layout(layout)?;
            self.clear_orphan_locations()
        })
    }

    pub(crate) fn write_layout(&self, layout: &Layout) -> Result<()> {
        let now = now_ms();
        self.conn.execute("DELETE FROM templates", [])?;
        self.conn.execute("DELETE FROM floors", [])?;
        for (table, docs) in [("templates", &layout.templates), ("floors", &layout.floors)] {
            for (i, d) in docs.iter().enumerate() {
                self.conn.execute(
                    &format!("INSERT INTO {table} (uid, position, doc, updated_at) VALUES (?1, ?2, ?3, ?4)"),
                    params![doc_id(d)?, i as i64, d.to_string(), now],
                )?;
            }
        }
        Ok(())
    }

    /// Clears the place of every copy that points somewhere the stored layout does not have.
    pub(crate) fn clear_orphan_locations(&self) -> Result<usize> {
        let valid = valid_cells(&self.get_layout()?);
        let mut stmt = self.conn.prepare("SELECT uid, bookcase_uid, cell_uid FROM copies WHERE bookcase_uid IS NOT NULL")?;
        let placed: Vec<(String, String, String)> = stmt
            .query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))?
            .collect::<rusqlite::Result<_>>()?;
        let mut cleared = 0;
        for (uid, case, cell) in placed {
            if !valid.get(&case).is_some_and(|cells| cells.contains(&cell)) {
                self.conn.execute(
                    "UPDATE copies SET bookcase_uid = NULL, cell_uid = NULL, updated_at = ?1 WHERE uid = ?2",
                    params![now_ms(), uid],
                )?;
                cleared += 1;
            }
        }
        Ok(cleared)
    }

    // ----- copies ---------------------------------------------------------------------------

    /// Every copy (of live and trashed books), oldest first.
    pub fn list_copies(&self) -> Result<Vec<BookCopy>> {
        let mut stmt = self.conn.prepare("SELECT * FROM copies ORDER BY created_at, uid")?;
        let rows = stmt.query_map([], row_to_copy)?;
        Ok(rows.collect::<rusqlite::Result<_>>()?)
    }

    fn get_copy(&self, uid: &str) -> Result<BookCopy> {
        self.conn
            .query_row("SELECT * FROM copies WHERE uid = ?1", [uid], row_to_copy)
            .map_err(|e| match e {
                rusqlite::Error::QueryReturnedNoRows => Error::NotFound,
                other => other.into(),
            })
    }

    /// Adds another, unplaced copy of a book (for the librarian mode).
    pub fn add_copy(&self, book_uid: &str) -> Result<BookCopy> {
        self.atomically(|| {
            let exists: i64 = self.conn.query_row("SELECT COUNT(*) FROM books WHERE uid = ?1", [book_uid], |r| r.get(0))?;
            if exists == 0 {
                return Err(Error::NotFound);
            }
            let have: i64 = self.conn.query_row("SELECT COUNT(*) FROM copies WHERE book_uid = ?1", [book_uid], |r| r.get(0))?;
            if have >= MAX_COPIES_PER_BOOK {
                return Err(Error::Invalid(format!("a book can have at most {MAX_COPIES_PER_BOOK} copies")));
            }
            let now = now_ms();
            let uid: String = self.conn.query_row("SELECT lower(hex(randomblob(16)))", [], |r| r.get(0))?;
            self.conn.execute(
                "INSERT INTO copies (uid, book_uid, created_at, updated_at) VALUES (?1, ?2, ?3, ?3)",
                params![uid, book_uid, now],
            )?;
            self.get_copy(&uid)
        })
    }

    /// Sets the place and note of a copy. The place must exist in the stored layout.
    pub fn update_copy(&self, uid: &str, input: &CopyInput) -> Result<BookCopy> {
        let note: String = input.note.trim().chars().take(MAX_NOTE_CHARS).collect();
        let (case, cell) = match (&input.bookcase_uid, &input.cell_uid) {
            (None, None) => (None, None),
            (Some(a), Some(b)) if !a.is_empty() && !b.is_empty() => {
                let valid = valid_cells(&self.get_layout()?);
                if !valid.get(a).is_some_and(|cells| cells.contains(b)) {
                    return Err(Error::Invalid("that place does not exist in the layout".into()));
                }
                (Some(a.clone()), Some(b.clone()))
            }
            _ => return Err(Error::Invalid("a place needs both a bookcase and a cell".into())),
        };
        let n = self.conn.execute(
            "UPDATE copies SET bookcase_uid = ?1, cell_uid = ?2, note = ?3, updated_at = ?4 WHERE uid = ?5",
            params![case, cell, note, now_ms(), uid],
        )?;
        if n == 0 {
            return Err(Error::NotFound);
        }
        self.get_copy(uid)
    }

    /// Removes a copy. A book's last copy cannot be removed.
    pub fn delete_copy(&self, uid: &str) -> Result<()> {
        self.atomically(|| {
            let c = self.get_copy(uid)?;
            let have: i64 = self.conn.query_row("SELECT COUNT(*) FROM copies WHERE book_uid = ?1", [&c.book_uid], |r| r.get(0))?;
            if have <= 1 {
                return Err(Error::Invalid("a book always keeps at least one copy".into()));
            }
            self.conn.execute("DELETE FROM copies WHERE uid = ?1", [uid])?;
            Ok(())
        })
    }

    // ----- settings -------------------------------------------------------------------------

    pub fn librarian_mode(&self) -> Result<bool> {
        let v: Option<String> = self
            .conn
            .query_row("SELECT value FROM settings WHERE key = 'librarian_mode'", [], |r| r.get(0))
            .ok();
        Ok(v.as_deref() == Some("1"))
    }

    pub fn set_librarian_mode(&self, on: bool) -> Result<()> {
        self.conn.execute(
            "INSERT INTO settings (key, value) VALUES ('librarian_mode', ?1)
             ON CONFLICT(key) DO UPDATE SET value = excluded.value",
            [if on { "1" } else { "0" }],
        )?;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{BookInput, ImportMode, MIGRATIONS};
    use serde_json::json;

    fn input(title: &str) -> BookInput {
        BookInput { title: title.into(), author: "A".into(), ..Default::default() }
    }

    fn layout() -> Layout {
        Layout {
            templates: vec![
                json!({"id":"t1","name":"T1","numbering":"bottom-up","tiers":[{"id":"r1","cells":[{"id":"c1"},{"id":"c2"}]},{"id":"r2","cells":[{"id":"c3"}]}]}),
                json!({"id":"t2","name":"T2","numbering":"top-down","tiers":[{"id":"r3","cells":[{"id":"c4"}]}]}),
            ],
            floors: vec![json!({"id":"f1","name":"1F","cols":12,"rows":14,"items":[
                {"id":"case1","label":"A","x":0,"y":0,"w":2,"h":1,"rot":0,"templateId":"t1"},
                {"id":"case2","label":"B","x":4,"y":0,"w":2,"h":1,"rot":0},
                {"id":"case3","label":"C","x":8,"y":0,"w":2,"h":1,"rot":0,"templateId":"t1"}]})],
        }
    }

    fn place(case: &str, cell: &str) -> CopyInput {
        CopyInput { bookcase_uid: Some(case.into()), cell_uid: Some(cell.into()), note: String::new() }
    }

    #[test]
    fn every_book_gets_one_copy_and_loses_it_when_purged() {
        let db = Db::open_in_memory().unwrap();
        let a = db.add(&input("A")).unwrap();
        let b = db.add(&input("B")).unwrap();
        let copies = db.list_copies().unwrap();
        assert_eq!(copies.len(), 2);
        assert!(copies.iter().all(|c| c.bookcase_uid.is_none() && c.cell_uid.is_none() && c.note.is_empty()));
        assert!(copies.iter().any(|c| c.book_uid == a.uid) && copies.iter().any(|c| c.book_uid == b.uid));
        db.trash(a.id).unwrap();
        assert_eq!(db.list_copies().unwrap().len(), 2, "trashed books keep their copies");
        db.purge(a.id).unwrap();
        assert_eq!(db.list_copies().unwrap().len(), 1);
        db.trash(b.id).unwrap();
        db.empty_trash().unwrap();
        assert!(db.list_copies().unwrap().is_empty());
    }

    #[test]
    fn csv_import_also_creates_copies() {
        let db = Db::open_in_memory().unwrap();
        db.import_csv("title,author\nOne,X\nTwo,Y\n", ImportMode::Skip).unwrap();
        assert_eq!(db.list_copies().unwrap().len(), 2);
    }

    #[test]
    fn migration_from_v2_gives_existing_books_a_copy_and_keeps_a_backup() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("old.db");
        {
            let c = rusqlite::Connection::open(&path).unwrap();
            for sql in &MIGRATIONS[..2] {
                c.execute_batch(sql).unwrap();
            }
            c.execute("INSERT INTO books (uid, title, author, created_at, updated_at) VALUES ('u1','A','x',5,6), ('u2','B','y',7,8)", []).unwrap();
            c.pragma_update(None, "user_version", 2).unwrap();
        }
        let db = Db::open(&path).unwrap();
        let copies = db.list_copies().unwrap();
        assert_eq!(copies.len(), 2);
        assert_eq!(copies[0].book_uid, "u1");
        assert_eq!((copies[0].created_at, copies[0].updated_at), (5, 6));
        assert!(dir.path().join("old.db.bak-v2").exists());
        assert_eq!(db.get_layout().unwrap(), Layout::default());
        assert!(!db.librarian_mode().unwrap());
    }

    #[test]
    fn reopening_heals_a_book_that_has_no_copy() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("h.db");
        {
            let db = Db::open(&path).unwrap();
            db.add(&input("A")).unwrap();
            db.conn.execute("DELETE FROM copies", []).unwrap();
        }
        assert_eq!(Db::open(&path).unwrap().list_copies().unwrap().len(), 1);
    }

    #[test]
    fn layout_roundtrip_keeps_order_and_validates() {
        let db = Db::open_in_memory().unwrap();
        assert_eq!(db.save_layout(&layout()).unwrap(), 0);
        assert_eq!(db.get_layout().unwrap(), layout());
        let mut swapped = layout();
        swapped.templates.reverse();
        db.save_layout(&swapped).unwrap();
        assert_eq!(db.get_layout().unwrap().templates[0]["id"], "t2");
        let mut dup = layout();
        dup.templates.push(dup.templates[0].clone());
        assert!(matches!(db.save_layout(&dup), Err(Error::Invalid(_))));
        let no_id = Layout { floors: vec![json!({"name":"x"})], ..Default::default() };
        assert!(matches!(db.save_layout(&no_id), Err(Error::Invalid(_))));
        let not_obj = Layout { templates: vec![json!("x")], ..Default::default() };
        assert!(matches!(db.save_layout(&not_obj), Err(Error::Invalid(_))));
        assert_eq!(db.get_layout().unwrap().templates[0]["id"], "t2", "a rejected save changes nothing");
    }

    #[test]
    fn update_copy_checks_the_place() {
        let db = Db::open_in_memory().unwrap();
        db.add(&input("A")).unwrap();
        let uid = db.list_copies().unwrap()[0].uid.clone();
        assert!(matches!(db.update_copy(&uid, &place("case1", "c1")), Err(Error::Invalid(_))), "no layout yet");
        db.save_layout(&layout()).unwrap();
        let c = db.update_copy(&uid, &CopyInput { note: "  left side  ".into(), ..place("case1", "c2") }).unwrap();
        assert_eq!((c.bookcase_uid.as_deref(), c.cell_uid.as_deref(), c.note.as_str()), (Some("case1"), Some("c2"), "left side"));
        for bad in [place("case1", "c4"), place("case2", "c1"), place("nope", "c1"), place("case1", ""), CopyInput { bookcase_uid: Some("case1".into()), ..Default::default() }] {
            assert!(matches!(db.update_copy(&uid, &bad), Err(Error::Invalid(_))));
        }
        assert_eq!(db.list_copies().unwrap()[0].cell_uid.as_deref(), Some("c2"), "a rejected edit changes nothing");
        let cleared = db.update_copy(&uid, &CopyInput::default()).unwrap();
        assert!(cleared.bookcase_uid.is_none() && cleared.cell_uid.is_none());
        assert!(matches!(db.update_copy("nope", &CopyInput::default()), Err(Error::NotFound)));
    }

    #[test]
    fn two_bookcases_of_one_type_hold_their_own_books() {
        let db = Db::open_in_memory().unwrap();
        let a = db.add(&input("A")).unwrap();
        let b = db.add(&input("B")).unwrap();
        db.save_layout(&layout()).unwrap();
        let cs = db.list_copies().unwrap();
        let (ca, cb) = (cs.iter().find(|c| c.book_uid == a.uid).unwrap(), cs.iter().find(|c| c.book_uid == b.uid).unwrap());
        db.update_copy(&ca.uid, &place("case1", "c1")).unwrap();
        db.update_copy(&cb.uid, &place("case3", "c1")).unwrap();
        let mut l = layout();
        l.floors[0]["items"].as_array_mut().unwrap().remove(0);
        assert_eq!(db.save_layout(&l).unwrap(), 1);
        let after = db.list_copies().unwrap();
        assert!(after.iter().find(|c| c.book_uid == a.uid).unwrap().bookcase_uid.is_none());
        assert_eq!(after.iter().find(|c| c.book_uid == b.uid).unwrap().bookcase_uid.as_deref(), Some("case3"));
    }

    #[test]
    fn saving_a_layout_clears_places_that_no_longer_exist() {
        let db = Db::open_in_memory().unwrap();
        for t in ["A", "B", "C", "D"] {
            db.add(&input(t)).unwrap();
        }
        db.save_layout(&layout()).unwrap();
        let uids: Vec<String> = db.list_copies().unwrap().into_iter().map(|c| c.uid).collect();
        db.update_copy(&uids[0], &place("case1", "c1")).unwrap();
        db.update_copy(&uids[1], &place("case1", "c3")).unwrap();
        db.update_copy(&uids[2], &place("case3", "c2")).unwrap();
        let mut l = layout();
        l.templates[0]["tiers"][0]["cells"].as_array_mut().unwrap().remove(1); // template loses cell c2
        l.floors[0]["items"][0]["templateId"] = json!("t2"); // case1 becomes another type
        let cleared = db.save_layout(&l).unwrap();
        assert_eq!(cleared, 3, "c1 and c3 sit in case1, which changed type; c2 is gone");
        assert!(db.list_copies().unwrap().iter().all(|c| c.bookcase_uid.is_none()));
        assert_eq!(db.save_layout(&l).unwrap(), 0);
    }

    #[test]
    fn extra_copies_can_be_added_and_removed_but_the_last_stays() {
        let db = Db::open_in_memory().unwrap();
        let a = db.add(&input("A")).unwrap();
        let extra = db.add_copy(&a.uid).unwrap();
        assert_eq!(db.list_copies().unwrap().len(), 2);
        db.delete_copy(&extra.uid).unwrap();
        let last = db.list_copies().unwrap()[0].uid.clone();
        assert!(matches!(db.delete_copy(&last), Err(Error::Invalid(_))));
        assert!(matches!(db.delete_copy("nope"), Err(Error::NotFound)));
        assert!(matches!(db.add_copy("nope"), Err(Error::NotFound)));
        for _ in 0..98 {
            db.add_copy(&a.uid).unwrap();
        }
        assert!(matches!(db.add_copy(&a.uid), Err(Error::Invalid(_))));
    }

    #[test]
    fn librarian_mode_defaults_to_off_and_is_remembered() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("s.db");
        let db = Db::open(&path).unwrap();
        assert!(!db.librarian_mode().unwrap());
        db.set_librarian_mode(true).unwrap();
        db.set_librarian_mode(true).unwrap();
        assert!(Db::open(&path).unwrap().librarian_mode().unwrap());
        db.set_librarian_mode(false).unwrap();
        assert!(!db.librarian_mode().unwrap());
    }

    #[test]
    fn atomically_rolls_back_on_error() {
        let db = Db::open_in_memory().unwrap();
        let r: Result<()> = db.atomically(|| {
            db.conn.execute("INSERT INTO settings (key, value) VALUES ('k', 'v')", [])?;
            Err(Error::Invalid("boom".into()))
        });
        assert!(r.is_err());
        let n: i64 = db.conn.query_row("SELECT COUNT(*) FROM settings", [], |r| r.get(0)).unwrap();
        assert_eq!(n, 0);
    }
}

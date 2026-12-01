//! Full backup of a library as one JSON file: books (also the trashed ones), their copies and places,
//! the bookcase layouts and the librarian-mode switch. Unlike CSV nothing is lost, so it is the
//! format for moving a whole library between devices or for a safety copy.
//!
//! Records refer to each other by `uid`, never by the numeric ids of one database file.

use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::HashSet;

use crate::locations::{check_layout, doc_id, BookCopy, Layout};
use crate::{clean_input, now_ms, BookInput, Db, Error, Result};

pub const BACKUP_FORMAT: &str = "mybooksort-backup";
pub const BACKUP_VERSION: u32 = 1;

/// What importing does with what is already in the library.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum BackupMode {
    /// Add what the file has and the library lacks (matched by uid); never change an existing record.
    Merge,
    /// The library becomes exactly the file. The old file is kept next to it as `*.bak-import`.
    Replace,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BackupPreview {
    /// Counts in the file.
    pub books: usize,
    pub copies: usize,
    pub templates: usize,
    pub floors: usize,
    /// Books of the file that the library does not have yet.
    pub new_books: usize,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BackupSummary {
    pub books_added: usize,
    /// Books of the file that the library already had (merge keeps its version).
    pub books_skipped: usize,
    pub copies_added: usize,
    pub templates_added: usize,
    pub floors_added: usize,
    /// Copies that lost their place because the layout does not contain it.
    pub cleared_locations: usize,
    pub replaced: bool,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct BackupBook {
    uid: String,
    title: String,
    author: String,
    #[serde(default)]
    publisher: String,
    #[serde(default)]
    tags: Vec<String>,
    #[serde(default)]
    description: String,
    #[serde(default)]
    format: String,
    created_at: i64,
    updated_at: i64,
    #[serde(default)]
    deleted_at: Option<i64>,
}

#[derive(Debug, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
struct BackupSettings {
    librarian_mode: bool,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct BackupFile {
    format: String,
    version: u32,
    exported_at: i64,
    books: Vec<BackupBook>,
    #[serde(default)]
    copies: Vec<BookCopy>,
    #[serde(default)]
    templates: Vec<Value>,
    #[serde(default)]
    floors: Vec<Value>,
    #[serde(default)]
    settings: BackupSettings,
}

fn valid_uid(uid: &str) -> bool {
    !uid.is_empty() && uid.chars().count() <= 100
}

/// Parses and checks a backup file. Books are normalised like any other input.
fn parse(text: &str) -> Result<BackupFile> {
    let text = text.trim_start_matches('\u{feff}');
    let mut file: BackupFile = serde_json::from_str(text).map_err(|e| Error::Invalid(format!("not a mybooksort backup: {e}")))?;
    if file.format != BACKUP_FORMAT {
        return Err(Error::Invalid("not a mybooksort backup".into()));
    }
    if file.version == 0 || file.version > BACKUP_VERSION {
        return Err(Error::Invalid(format!(
            "this backup is version {}, this version of mybooksort reads up to {BACKUP_VERSION}",
            file.version
        )));
    }
    let mut book_uids = HashSet::new();
    for b in &mut file.books {
        if !valid_uid(&b.uid) || !book_uids.insert(b.uid.clone()) {
            return Err(Error::Invalid("backup has a book without a usable id, or a repeated one".into()));
        }
        let c = clean_input(&BookInput {
            title: b.title.clone(),
            author: b.author.clone(),
            publisher: b.publisher.clone(),
            tags: b.tags.clone(),
            description: b.description.clone(),
            format: b.format.clone(),
        })?;
        (b.title, b.author, b.publisher, b.tags, b.description, b.format) = (c.title, c.author, c.publisher, c.tags, c.description, c.format);
    }
    let mut copy_uids = HashSet::new();
    for c in &mut file.copies {
        if !valid_uid(&c.uid) || !copy_uids.insert(c.uid.clone()) {
            return Err(Error::Invalid("backup has a copy without a usable id, or a repeated one".into()));
        }
        if !book_uids.contains(&c.book_uid) {
            return Err(Error::Invalid("backup has a copy of a book that is not in the file".into()));
        }
        if c.bookcase_uid.is_some() != c.cell_uid.is_some() {
            return Err(Error::Invalid("backup has a copy with half a place".into()));
        }
        c.note = c.note.trim().chars().take(500).collect();
    }
    check_layout(&Layout { templates: file.templates.clone(), floors: file.floors.clone() })?;
    Ok(file)
}

impl Db {
    /// The whole library as pretty-printed JSON text.
    pub fn export_backup(&self) -> Result<String> {
        let mut stmt = self.conn.prepare("SELECT * FROM books ORDER BY id")?;
        let books = stmt
            .query_map([], crate::row_to_book)?
            .collect::<rusqlite::Result<Vec<_>>>()?
            .into_iter()
            .map(|b| BackupBook {
                uid: b.uid,
                title: b.title,
                author: b.author,
                publisher: b.publisher,
                tags: b.tags,
                description: b.description,
                format: b.format,
                created_at: b.created_at,
                updated_at: b.updated_at,
                deleted_at: b.deleted_at,
            })
            .collect();
        let layout = self.get_layout()?;
        let file = BackupFile {
            format: BACKUP_FORMAT.into(),
            version: BACKUP_VERSION,
            exported_at: now_ms(),
            books,
            copies: self.list_copies()?,
            templates: layout.templates,
            floors: layout.floors,
            settings: BackupSettings { librarian_mode: self.librarian_mode()? },
        };
        let mut out = serde_json::to_string_pretty(&file).map_err(|e| Error::Invalid(e.to_string()))?;
        out.push('\n');
        Ok(out)
    }

    /// Counts what is in a backup file, without changing anything.
    pub fn preview_backup(&self, text: &str) -> Result<BackupPreview> {
        let file = parse(text)?;
        let have = self.book_uids()?;
        Ok(BackupPreview {
            books: file.books.len(),
            copies: file.copies.len(),
            templates: file.templates.len(),
            floors: file.floors.len(),
            new_books: file.books.iter().filter(|b| !have.contains(&b.uid)).count(),
        })
    }

    fn book_uids(&self) -> Result<HashSet<String>> {
        let mut stmt = self.conn.prepare("SELECT uid FROM books")?;
        let rows = stmt.query_map([], |r| r.get::<_, String>(0))?;
        Ok(rows.collect::<rusqlite::Result<_>>()?)
    }

    fn insert_backup_book(&self, b: &BackupBook) -> Result<()> {
        self.conn.execute(
            "INSERT INTO books (uid, title, author, publisher, tags, description, format, created_at, updated_at, deleted_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)",
            rusqlite::params![b.uid, b.title, b.author, b.publisher, b.tags.join(" "), b.description, b.format, b.created_at, b.updated_at, b.deleted_at],
        )?;
        Ok(())
    }

    fn insert_backup_copy(&self, c: &BookCopy) -> Result<()> {
        self.conn.execute(
            "INSERT INTO copies (uid, book_uid, bookcase_uid, cell_uid, note, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            rusqlite::params![c.uid, c.book_uid, c.bookcase_uid, c.cell_uid, c.note, c.created_at, c.updated_at],
        )?;
        Ok(())
    }

    /// Imports a backup file. See [`BackupMode`]. Everything happens or nothing does.
    pub fn import_backup(&self, text: &str, mode: BackupMode) -> Result<BackupSummary> {
        let file = parse(text)?;
        if mode == BackupMode::Replace {
            if let Some(p) = &self.path {
                let mut bak = p.as_os_str().to_owned();
                bak.push(".bak-import");
                std::fs::copy(p, std::path::PathBuf::from(bak))?;
            }
        }
        self.atomically(|| {
            let mut s = BackupSummary {
                books_added: 0,
                books_skipped: 0,
                copies_added: 0,
                templates_added: 0,
                floors_added: 0,
                cleared_locations: 0,
                replaced: mode == BackupMode::Replace,
            };
            let (have_books, mut have_copies, mut layout) = match mode {
                BackupMode::Replace => {
                    self.conn.execute("DELETE FROM copies", [])?;
                    self.conn.execute("DELETE FROM books", [])?;
                    (HashSet::new(), HashSet::new(), Layout::default())
                }
                BackupMode::Merge => {
                    let copies: HashSet<String> = self.list_copies()?.into_iter().map(|c| c.uid).collect();
                    (self.book_uids()?, copies, self.get_layout()?)
                }
            };
            for b in &file.books {
                if have_books.contains(&b.uid) {
                    s.books_skipped += 1;
                } else {
                    self.insert_backup_book(b)?;
                    s.books_added += 1;
                }
            }
            for c in &file.copies {
                if have_copies.insert(c.uid.clone()) {
                    self.insert_backup_copy(c)?;
                    s.copies_added += 1;
                }
            }
            let known = |docs: &[Value]| docs.iter().filter_map(|d| doc_id(d).ok()).collect::<HashSet<_>>();
            let (have_t, have_f) = (known(&layout.templates), known(&layout.floors));
            for t in file.templates.iter().filter(|t| doc_id(t).is_ok_and(|id| !have_t.contains(&id))) {
                layout.templates.push(t.clone());
                s.templates_added += 1;
            }
            for f in file.floors.iter().filter(|f| doc_id(f).is_ok_and(|id| !have_f.contains(&id))) {
                layout.floors.push(f.clone());
                s.floors_added += 1;
            }
            check_layout(&layout)?;
            self.write_layout(&layout)?;
            if mode == BackupMode::Replace {
                self.set_librarian_mode(file.settings.librarian_mode)?;
            }
            self.ensure_copies()?;
            s.cleared_locations = self.clear_orphan_locations()?;
            Ok(s)
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::locations::CopyInput;
    use serde_json::json;

    const FIXTURE: &str = include_str!("../../tests/fixtures/backup-v1.json");

    fn input(title: &str) -> BookInput {
        BookInput { title: title.into(), author: "A".into(), ..Default::default() }
    }

    fn layout() -> Layout {
        Layout {
            templates: vec![json!({"id":"t1","name":"T","numbering":"bottom-up","tiers":[{"id":"r1","cells":[{"id":"c1"},{"id":"c2"}]},{"id":"r2","cells":[{"id":"c3"}]}]})],
            floors: vec![json!({"id":"f1","name":"1F","cols":12,"rows":14,"items":[{"id":"case1","label":"A","x":0,"y":0,"w":2,"h":1,"rot":0,"templateId":"t1"},{"id":"case2","label":"B","x":4,"y":0,"w":2,"h":1,"rot":0}]})],
        }
    }

    fn place(cell: &str) -> CopyInput {
        CopyInput { bookcase_uid: Some("case1".into()), cell_uid: Some(cell.into()), note: String::new() }
    }

    fn strip_time(mut v: Value) -> Value {
        v.as_object_mut().unwrap().remove("exportedAt");
        v
    }

    #[test]
    fn shared_fixture_roundtrips_exactly() {
        let db = Db::open_in_memory().unwrap();
        let s = db.import_backup(FIXTURE, BackupMode::Replace).unwrap();
        assert_eq!((s.books_added, s.copies_added, s.templates_added, s.floors_added, s.cleared_locations), (2, 3, 1, 1, 0));
        assert!(db.librarian_mode().unwrap());
        let out: Value = serde_json::from_str(&db.export_backup().unwrap()).unwrap();
        let want: Value = serde_json::from_str(FIXTURE).unwrap();
        assert_eq!(strip_time(out), strip_time(want));
    }

    #[test]
    fn export_and_import_into_empty_library_keeps_everything() {
        let a = Db::open_in_memory().unwrap();
        let b1 = a.add(&input("One")).unwrap();
        let b2 = a.add(&input("Two")).unwrap();
        a.trash(b2.id).unwrap();
        a.save_layout(&layout()).unwrap();
        let copy = &a.list_copies().unwrap()[0];
        a.update_copy(&copy.uid, &CopyInput { note: "top shelf".into(), ..place("c2") }).unwrap();
        a.add_copy(&b1.uid).unwrap();
        a.set_librarian_mode(true).unwrap();

        let text = a.export_backup().unwrap();
        let b = Db::open_in_memory().unwrap();
        let s = b.import_backup(&text, BackupMode::Merge).unwrap();
        assert_eq!((s.books_added, s.copies_added, s.templates_added, s.floors_added), (2, 3, 1, 1));
        assert_eq!(b.list(false).unwrap().len(), 1);
        assert_eq!(b.list(true).unwrap().len(), 1, "trashed book stays trashed");
        assert_eq!(b.get_layout().unwrap(), a.get_layout().unwrap());
        let (ca, cb) = (a.list_copies().unwrap(), b.list_copies().unwrap());
        assert_eq!(ca, cb);
        assert_eq!(cb.iter().filter(|c| c.cell_uid.as_deref() == Some("c2")).count(), 1);
        assert!(!b.librarian_mode().unwrap(), "merge does not touch the switch");
    }

    #[test]
    fn merge_only_adds_and_is_repeatable() {
        let db = Db::open_in_memory().unwrap();
        db.import_backup(FIXTURE, BackupMode::Replace).unwrap();
        let book = db.list(false).unwrap().remove(0);
        db.update(book.id, &input("Edited title")).unwrap();
        let before = db.export_backup().unwrap();
        let s = db.import_backup(FIXTURE, BackupMode::Merge).unwrap();
        assert_eq!((s.books_added, s.books_skipped, s.copies_added, s.templates_added, s.floors_added), (0, 2, 0, 0, 0));
        assert_eq!(strip_time(serde_json::from_str(&before).unwrap()), strip_time(serde_json::from_str(&db.export_backup().unwrap()).unwrap()));
        assert_eq!(db.list(false).unwrap()[0].title, "Edited title", "existing records are never overwritten");
    }

    #[test]
    fn replace_swaps_the_library_and_keeps_a_copy_of_the_old_file() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("lib.db");
        let db = Db::open(&path).unwrap();
        db.add(&input("Will vanish")).unwrap();
        db.set_librarian_mode(false).unwrap();
        let s = db.import_backup(FIXTURE, BackupMode::Replace).unwrap();
        assert!(s.replaced);
        assert_eq!(db.list(false).unwrap().len() + db.list(true).unwrap().len(), 2);
        assert!(db.list(false).unwrap().iter().all(|b| b.title != "Will vanish"));
        assert!(db.librarian_mode().unwrap());
        let bak = dir.path().join("lib.db.bak-import");
        assert!(bak.exists());
        assert_eq!(Db::open(&bak).unwrap().list(false).unwrap()[0].title, "Will vanish");
    }

    #[test]
    fn locations_that_the_layout_lacks_are_cleared_on_import() {
        let mut v: Value = serde_json::from_str(FIXTURE).unwrap();
        v["floors"][0]["items"][0]["templateId"] = json!("missing");
        let db = Db::open_in_memory().unwrap();
        let s = db.import_backup(&v.to_string(), BackupMode::Replace).unwrap();
        assert_eq!(s.cleared_locations, 1);
        assert!(db.list_copies().unwrap().iter().all(|c| c.bookcase_uid.is_none()));
    }

    #[test]
    fn a_book_without_copies_in_the_file_gets_one() {
        let mut v: Value = serde_json::from_str(FIXTURE).unwrap();
        v["copies"] = json!([]);
        let db = Db::open_in_memory().unwrap();
        db.import_backup(&v.to_string(), BackupMode::Replace).unwrap();
        assert_eq!(db.list_copies().unwrap().len(), 2);
    }

    #[test]
    fn preview_counts_without_changing_anything() {
        let db = Db::open_in_memory().unwrap();
        let p = db.preview_backup(FIXTURE).unwrap();
        assert_eq!(p, BackupPreview { books: 2, copies: 3, templates: 1, floors: 1, new_books: 2 });
        assert!(db.list(false).unwrap().is_empty());
        db.import_backup(FIXTURE, BackupMode::Merge).unwrap();
        assert_eq!(db.preview_backup(FIXTURE).unwrap().new_books, 0);
    }

    #[test]
    fn bad_files_are_rejected_and_change_nothing() {
        let db = Db::open_in_memory().unwrap();
        db.add(&input("Keep")).unwrap();
        let base: Value = serde_json::from_str(FIXTURE).unwrap();
        let mut cases: Vec<(&str, String)> = vec![("not json", "hello".into()), ("csv", "title,author\nA,B".into())];
        let edit = |f: &dyn Fn(&mut Value)| {
            let mut v = base.clone();
            f(&mut v);
            v.to_string()
        };
        cases.push(("wrong format", edit(&|v| v["format"] = json!("other"))));
        cases.push(("newer version", edit(&|v| v["version"] = json!(2))));
        cases.push(("version 0", edit(&|v| v["version"] = json!(0))));
        cases.push(("repeated book uid", edit(&|v| v["books"][1]["uid"] = v["books"][0]["uid"].clone())));
        cases.push(("empty title", edit(&|v| v["books"][0]["title"] = json!("  "))));
        cases.push(("copy of unknown book", edit(&|v| v["copies"][0]["bookUid"] = json!("nope"))));
        cases.push(("half a place", edit(&|v| v["copies"][0]["cellUid"] = Value::Null)));
        cases.push(("repeated copy uid", edit(&|v| v["copies"][1]["uid"] = v["copies"][0]["uid"].clone())));
        cases.push(("layout without id", edit(&|v| v["floors"][0].as_object_mut().unwrap().remove("id").map(|_| ()).unwrap_or(()))));
        cases.push(("repeated template id", edit(&|v| v["templates"] = json!([v["templates"][0].clone(), v["templates"][0].clone()]))));
        for (name, text) in cases {
            for mode in [BackupMode::Merge, BackupMode::Replace] {
                assert!(matches!(db.import_backup(&text, mode), Err(Error::Invalid(_))), "{name} ({mode:?})");
            }
            assert!(db.preview_backup(&text).is_err(), "{name} preview");
        }
        assert_eq!(db.list(false).unwrap().len(), 1);
        assert_eq!(db.list_copies().unwrap().len(), 1);
    }

    #[test]
    fn utf8_bom_is_accepted() {
        let db = Db::open_in_memory().unwrap();
        db.import_backup(&format!("\u{feff}{FIXTURE}"), BackupMode::Merge).unwrap();
        assert_eq!(db.list(false).unwrap().len(), 1);
    }
}

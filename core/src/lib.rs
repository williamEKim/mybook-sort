//! mybooksort-core: storage layer for the mybooksort desktop app.
//!
//! Everything that touches the database or CSV lives here so it can be unit-tested
//! without any GUI libraries. The Tauri shell (`src-tauri`) only wraps these calls.

use rusqlite::{params, Connection, Row};
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

/// File name of the library database inside the data directory.
pub const DB_FILE_NAME: &str = "mybooksort.db";

/// Ordered list of schema migrations. Index `i` upgrades schema version `i` to `i + 1`.
/// Never edit an existing entry once released: append a new one instead.
const MIGRATIONS: &[&str] = &[
    // v0 -> v1: initial schema
    "CREATE TABLE books (
        id          INTEGER PRIMARY KEY AUTOINCREMENT,
        title       TEXT    NOT NULL,
        author      TEXT    NOT NULL,
        publisher   TEXT    NOT NULL DEFAULT '',
        tags        TEXT    NOT NULL DEFAULT '',
        description TEXT    NOT NULL DEFAULT '',
        format      TEXT    NOT NULL DEFAULT '',
        created_at  INTEGER NOT NULL,
        updated_at  INTEGER NOT NULL,
        deleted_at  INTEGER
    );
    CREATE INDEX idx_books_deleted ON books(deleted_at);",
    // v1 -> v2: a stable, random record id (`uid`) that is the same on every device. The numeric
    // `id` is local to one library file; `uid` is what a future sync would match records by.
    "ALTER TABLE books ADD COLUMN uid TEXT;
     UPDATE books SET uid = lower(hex(randomblob(16))) WHERE uid IS NULL;
     CREATE UNIQUE INDEX idx_books_uid ON books(uid);",
];

/// Schema version this build understands.
pub const SCHEMA_VERSION: i32 = MIGRATIONS.len() as i32;

#[derive(Debug, thiserror::Error)]
pub enum Error {
    #[error("database error: {0}")]
    Sqlite(#[from] rusqlite::Error),
    #[error("file error: {0}")]
    Io(#[from] std::io::Error),
    #[error("csv error: {0}")]
    Csv(#[from] csv::Error),
    #[error("{0}")]
    Invalid(String),
    #[error("not found")]
    NotFound,
    #[error(
        "this library was created by a newer version of mybooksort \
         (schema {found}, this version supports up to {supported})"
    )]
    TooNew { found: i32, supported: i32 },
}

pub type Result<T> = std::result::Result<T, Error>;

/// A record as returned to the UI.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Book {
    pub id: i64,
    /// Random 128-bit id (32 hex chars), stable for the life of the record.
    pub uid: String,
    pub title: String,
    pub author: String,
    pub publisher: String,
    pub tags: Vec<String>,
    pub description: String,
    /// `""` (unspecified), `"physical"`, `"ebook"` or `"edoc"`.
    pub format: String,
    pub created_at: i64,
    pub updated_at: i64,
    pub deleted_at: Option<i64>,
}

/// User-editable fields, used for add and update.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct BookInput {
    pub title: String,
    pub author: String,
    pub publisher: String,
    pub tags: Vec<String>,
    pub description: String,
    pub format: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportSummary {
    pub added: usize,
    pub skipped: usize,
}

fn now_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

/// Strip `#`, trim, replace inner whitespace with `-`, drop empties, dedupe case-insensitively.
pub fn normalize_tags<I, S>(tags: I) -> Vec<String>
where
    I: IntoIterator<Item = S>,
    S: AsRef<str>,
{
    let mut out: Vec<String> = Vec::new();
    for raw in tags {
        let t = raw.as_ref().trim().trim_start_matches('#').trim();
        if t.is_empty() {
            continue;
        }
        let t = t.split_whitespace().collect::<Vec<_>>().join("-");
        if !out.iter().any(|e| e.to_lowercase() == t.to_lowercase()) {
            out.push(t);
        }
    }
    out
}

/// Accepts loose spellings and returns one of `""`, `"physical"`, `"ebook"`, `"edoc"`.
pub fn normalize_format(raw: &str) -> String {
    let s: String = raw
        .trim()
        .to_lowercase()
        .chars()
        .filter(|c| c.is_alphanumeric())
        .collect();
    match s.as_str() {
        "physical" | "physicalbook" | "book" | "paper" | "print" | "종이책" | "실물" => "physical",
        "ebook" | "epub" | "전자책" => "ebook",
        "edoc" | "doc" | "document" | "pdf" | "전자문서" | "문서" => "edoc",
        _ => "",
    }
    .to_string()
}

fn clean_input(input: &BookInput) -> Result<BookInput> {
    let title = input.title.trim().to_string();
    let author = input.author.trim().to_string();
    if title.is_empty() {
        return Err(Error::Invalid("title is required".into()));
    }
    if author.is_empty() {
        return Err(Error::Invalid("author is required".into()));
    }
    Ok(BookInput {
        title,
        author,
        publisher: input.publisher.trim().to_string(),
        tags: normalize_tags(&input.tags),
        description: input.description.trim().to_string(),
        format: normalize_format(&input.format),
    })
}

fn row_to_book(row: &Row) -> rusqlite::Result<Book> {
    let tags: String = row.get("tags")?;
    Ok(Book {
        id: row.get("id")?,
        uid: row.get("uid")?,
        title: row.get("title")?,
        author: row.get("author")?,
        publisher: row.get("publisher")?,
        tags: tags.split_whitespace().map(str::to_string).collect(),
        description: row.get("description")?,
        format: row.get("format")?,
        created_at: row.get("created_at")?,
        updated_at: row.get("updated_at")?,
        deleted_at: row.get("deleted_at")?,
    })
}

fn dedupe_key(title: &str, author: &str) -> String {
    format!("{}\u{1f}{}", title.trim().to_lowercase(), author.trim().to_lowercase())
}

pub struct Db {
    conn: Connection,
    path: Option<PathBuf>,
}

impl Db {
    /// Opens (creating if needed) the database at `path`, migrating it to the current schema.
    /// Before migrating an existing library a copy is saved next to it as `<name>.bak-v<N>`.
    pub fn open(path: impl AsRef<Path>) -> Result<Self> {
        let path = path.as_ref().to_path_buf();
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent)?;
        }
        let conn = Connection::open(&path)?;
        Self::init(conn, Some(path))
    }

    pub fn open_in_memory() -> Result<Self> {
        Self::init(Connection::open_in_memory()?, None)
    }

    fn init(conn: Connection, path: Option<PathBuf>) -> Result<Self> {
        conn.busy_timeout(std::time::Duration::from_secs(5))?;
        // Single-file database (no -wal/-shm side files) so the folder is easy to sync or back up.
        conn.query_row("PRAGMA journal_mode = DELETE", [], |r| r.get::<_, String>(0))?;
        let db = Db { conn, path };
        db.migrate()?;
        Ok(db)
    }

    pub fn path(&self) -> Option<&Path> {
        self.path.as_deref()
    }

    fn migrate(&self) -> Result<()> {
        let found: i32 = self
            .conn
            .query_row("PRAGMA user_version", [], |r| r.get(0))?;
        if found > SCHEMA_VERSION {
            return Err(Error::TooNew {
                found,
                supported: SCHEMA_VERSION,
            });
        }
        if found == SCHEMA_VERSION {
            return Ok(());
        }
        if found > 0 {
            if let Some(p) = &self.path {
                let mut bak = p.as_os_str().to_owned();
                bak.push(format!(".bak-v{found}"));
                std::fs::copy(p, PathBuf::from(bak))?;
            }
        }
        let tx = self.conn.unchecked_transaction()?;
        for sql in &MIGRATIONS[found as usize..] {
            tx.execute_batch(sql)?;
        }
        tx.pragma_update(None, "user_version", SCHEMA_VERSION)?;
        tx.commit()?;
        Ok(())
    }

    /// Lists live records (`trashed == false`) or trashed ones, newest edits first.
    pub fn list(&self, trashed: bool) -> Result<Vec<Book>> {
        let sql = if trashed {
            "SELECT * FROM books WHERE deleted_at IS NOT NULL ORDER BY deleted_at DESC, id DESC"
        } else {
            "SELECT * FROM books WHERE deleted_at IS NULL ORDER BY updated_at DESC, id DESC"
        };
        let mut stmt = self.conn.prepare(sql)?;
        let rows = stmt.query_map([], row_to_book)?;
        Ok(rows.collect::<rusqlite::Result<Vec<_>>>()?)
    }

    pub fn get(&self, id: i64) -> Result<Book> {
        self.conn
            .query_row("SELECT * FROM books WHERE id = ?1", [id], row_to_book)
            .map_err(|e| match e {
                rusqlite::Error::QueryReturnedNoRows => Error::NotFound,
                other => other.into(),
            })
    }

    pub fn add(&self, input: &BookInput) -> Result<Book> {
        let i = clean_input(input)?;
        let now = now_ms();
        self.conn.execute(
            "INSERT INTO books (uid, title, author, publisher, tags, description, format, created_at, updated_at)
             VALUES (lower(hex(randomblob(16))), ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?7)",
            params![i.title, i.author, i.publisher, i.tags.join(" "), i.description, i.format, now],
        )?;
        self.get(self.conn.last_insert_rowid())
    }

    pub fn update(&self, id: i64, input: &BookInput) -> Result<Book> {
        let i = clean_input(input)?;
        let n = self.conn.execute(
            "UPDATE books SET title=?1, author=?2, publisher=?3, tags=?4, description=?5,
                    format=?6, updated_at=?7 WHERE id=?8",
            params![i.title, i.author, i.publisher, i.tags.join(" "), i.description, i.format, now_ms(), id],
        )?;
        if n == 0 {
            return Err(Error::NotFound);
        }
        self.get(id)
    }

    /// Moves a record to the trash (soft delete).
    pub fn trash(&self, id: i64) -> Result<()> {
        let n = self.conn.execute(
            "UPDATE books SET deleted_at = ?1 WHERE id = ?2 AND deleted_at IS NULL",
            params![now_ms(), id],
        )?;
        if n == 0 { Err(Error::NotFound) } else { Ok(()) }
    }

    pub fn restore(&self, id: i64) -> Result<()> {
        let n = self.conn.execute(
            "UPDATE books SET deleted_at = NULL WHERE id = ?1 AND deleted_at IS NOT NULL",
            [id],
        )?;
        if n == 0 { Err(Error::NotFound) } else { Ok(()) }
    }

    /// Permanently deletes a record. Only records already in the trash can be purged.
    pub fn purge(&self, id: i64) -> Result<()> {
        let n = self
            .conn
            .execute("DELETE FROM books WHERE id = ?1 AND deleted_at IS NOT NULL", [id])?;
        if n == 0 { Err(Error::NotFound) } else { Ok(()) }
    }

    pub fn empty_trash(&self) -> Result<usize> {
        Ok(self
            .conn
            .execute("DELETE FROM books WHERE deleted_at IS NOT NULL", [])?)
    }

    /// CSV (UTF-8 with BOM so Excel shows Korean correctly) of all live records.
    pub fn export_csv(&self) -> Result<String> {
        let mut w = csv::Writer::from_writer(Vec::new());
        w.write_record(["title", "author", "publisher", "tags", "description", "format"])?;
        for b in self.list(false)? {
            let tags = b.tags.iter().map(|t| format!("#{t}")).collect::<Vec<_>>().join(" ");
            w.write_record([
                csv_safe(&b.title),
                csv_safe(&b.author),
                csv_safe(&b.publisher),
                csv_safe(&tags),
                csv_safe(&b.description),
                b.format.clone(),
            ])?;
        }
        let bytes = w.into_inner().map_err(|e| Error::Invalid(e.to_string()))?;
        let mut out = String::from("\u{feff}");
        out.push_str(&String::from_utf8_lossy(&bytes));
        Ok(out)
    }

    /// Imports records from CSV text. Rows without title/author and rows that duplicate an
    /// existing live record (same title + author, case-insensitive) are skipped.
    pub fn import_csv(&self, text: &str) -> Result<ImportSummary> {
        let text = text.trim_start_matches('\u{feff}');
        let mut rdr = csv::ReaderBuilder::new().flexible(true).from_reader(text.as_bytes());
        let headers: Vec<String> = rdr
            .headers()?
            .iter()
            .map(|h| {
                h.trim()
                    .to_lowercase()
                    .chars()
                    .filter(|c| c.is_alphanumeric())
                    .collect()
            })
            .collect();
        let find = |names: &[&str]| headers.iter().position(|h| names.contains(&h.as_str()));
        let (ci_title, ci_author) = match (find(&["title", "제목"]), find(&["author", "저자"])) {
            (Some(t), Some(a)) => (t, a),
            _ => return Err(Error::Invalid("CSV needs at least 'title' and 'author' columns".into())),
        };
        let ci_pub = find(&["publisher", "출판사"]);
        let ci_tags = find(&["tags", "tag", "hashtag", "hashtags", "태그"]);
        let ci_desc = find(&["description", "shortdescription", "설명"]);
        let ci_fmt = find(&["format", "형식"]);

        let mut seen: std::collections::HashSet<String> = self
            .list(false)?
            .iter()
            .map(|b| dedupe_key(&b.title, &b.author))
            .collect();

        let mut summary = ImportSummary { added: 0, skipped: 0 };
        let tx = self.conn.unchecked_transaction()?;
        for rec in rdr.records() {
            let rec = rec?;
            let cell = |i: Option<usize>| {
                i.and_then(|i| rec.get(i)).map(csv_unsafe).unwrap_or_default()
            };
            let input = BookInput {
                title: cell(Some(ci_title)),
                author: cell(Some(ci_author)),
                publisher: cell(ci_pub),
                tags: cell(ci_tags)
                    .split(|c: char| c.is_whitespace() || c == ',')
                    .map(str::to_string)
                    .collect(),
                description: cell(ci_desc),
                format: cell(ci_fmt),
            };
            if input.title.trim().is_empty()
                || input.author.trim().is_empty()
                || !seen.insert(dedupe_key(&input.title, &input.author))
            {
                summary.skipped += 1;
                continue;
            }
            self.add(&input)?;
            summary.added += 1;
        }
        tx.commit()?;
        Ok(summary)
    }

    /// Makes `new_dir` the library location. If `new_dir` already holds a library it is left
    /// untouched and its path is returned; otherwise a consistent copy of this library is
    /// written there. The original file is never deleted.
    pub fn relocate(&self, new_dir: impl AsRef<Path>) -> Result<PathBuf> {
        let new_dir = new_dir.as_ref();
        std::fs::create_dir_all(new_dir)?;
        let target = new_dir.join(DB_FILE_NAME);
        if let Some(cur) = &self.path {
            if let (Ok(a), Ok(b)) = (cur.canonicalize(), target.canonicalize()) {
                if a == b {
                    return Ok(target);
                }
            }
        }
        if !target.exists() {
            let t = target
                .to_str()
                .ok_or_else(|| Error::Invalid("folder path is not valid UTF-8".into()))?;
            self.conn.execute("VACUUM INTO ?1", [t])?;
        }
        Ok(target)
    }
}

/// Neutralise spreadsheet formula injection when a cell starts with a formula trigger.
fn csv_safe(s: &str) -> String {
    match s.chars().next() {
        Some('=' | '+' | '-' | '@' | '\t' | '\r') => format!("'{s}"),
        _ => s.to_string(),
    }
}

/// Inverse of [`csv_safe`].
fn csv_unsafe(s: &str) -> String {
    let mut it = s.chars();
    if it.next() == Some('\'') {
        if let Some('=' | '+' | '-' | '@' | '\t' | '\r') = it.next() {
            return s[1..].to_string();
        }
    }
    s.to_string()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn input(title: &str, author: &str) -> BookInput {
        BookInput {
            title: title.into(),
            author: author.into(),
            ..Default::default()
        }
    }

    #[test]
    fn add_list_update_roundtrip() {
        let db = Db::open_in_memory().unwrap();
        let b = db
            .add(&BookInput {
                publisher: " Penguin ".into(),
                tags: vec!["#Philosophy".into(), "philosophy".into(), "to read".into(), "".into()],
                format: "E-Book".into(),
                ..input(" Meditations ", "Marcus Aurelius")
            })
            .unwrap();
        assert_eq!(b.title, "Meditations");
        assert_eq!(b.publisher, "Penguin");
        assert_eq!(b.tags, vec!["Philosophy", "to-read"]);
        assert_eq!(b.format, "ebook");
        assert_eq!(db.list(false).unwrap().len(), 1);

        let u = db.update(b.id, &input("Meditations (2nd ed.)", "Marcus Aurelius")).unwrap();
        assert_eq!(u.title, "Meditations (2nd ed.)");
        assert!(u.tags.is_empty());
        assert!(u.updated_at >= b.updated_at);
    }

    #[test]
    fn validation() {
        let db = Db::open_in_memory().unwrap();
        assert!(matches!(db.add(&input("  ", "x")), Err(Error::Invalid(_))));
        assert!(matches!(db.add(&input("x", " ")), Err(Error::Invalid(_))));
        assert!(matches!(db.update(42, &input("a", "b")), Err(Error::NotFound)));
    }

    #[test]
    fn trash_restore_purge() {
        let db = Db::open_in_memory().unwrap();
        let a = db.add(&input("A", "x")).unwrap();
        let b = db.add(&input("B", "y")).unwrap();
        assert!(matches!(db.purge(a.id), Err(Error::NotFound)), "cannot purge live record");
        db.trash(a.id).unwrap();
        assert_eq!(db.list(false).unwrap().len(), 1);
        assert_eq!(db.list(true).unwrap()[0].id, a.id);
        db.restore(a.id).unwrap();
        assert_eq!(db.list(false).unwrap().len(), 2);
        db.trash(a.id).unwrap();
        db.trash(b.id).unwrap();
        db.purge(a.id).unwrap();
        assert_eq!(db.empty_trash().unwrap(), 1);
        assert!(db.list(true).unwrap().is_empty());
    }

    #[test]
    fn csv_roundtrip_with_korean_and_special_cells() {
        let db = Db::open_in_memory().unwrap();
        db.add(&BookInput {
            description: "line1\nline2, with \"quotes\"".into(),
            tags: vec!["철학".into(), "rc".into()],
            format: "physical".into(),
            ..input("=SUM(A1)", "한강")
        })
        .unwrap();
        let csv = db.export_csv().unwrap();
        assert!(csv.starts_with('\u{feff}'));
        assert!(csv.contains("'=SUM(A1)"), "formula must be neutralised");

        let db2 = Db::open_in_memory().unwrap();
        let s = db2.import_csv(&csv).unwrap();
        assert_eq!(s, ImportSummary { added: 1, skipped: 0 });
        let b = &db2.list(false).unwrap()[0];
        assert_eq!(b.title, "=SUM(A1)");
        assert_eq!(b.author, "한강");
        assert_eq!(b.tags, vec!["철학", "rc"]);
        assert_eq!(b.description, "line1\nline2, with \"quotes\"");
        assert_eq!(b.format, "physical");

        // Importing the same file again skips the duplicate.
        assert_eq!(db2.import_csv(&csv).unwrap(), ImportSummary { added: 0, skipped: 1 });
    }

    #[test]
    fn csv_import_flexible_headers_and_errors() {
        let db = Db::open_in_memory().unwrap();
        let s = db
            .import_csv("Title,Author,Hashtag,Format\nDune,Frank Herbert,\"#scifi, classic\",e-book\n,nobody,,\n")
            .unwrap();
        assert_eq!(s, ImportSummary { added: 1, skipped: 1 });
        let b = &db.list(false).unwrap()[0];
        assert_eq!((b.tags.clone(), b.format.as_str()), (vec!["scifi".to_string(), "classic".to_string()], "ebook"));
        assert!(matches!(db.import_csv("foo,bar\n1,2\n"), Err(Error::Invalid(_))));
    }

    #[test]
    fn rejects_newer_schema_and_migrates_fresh_files() {
        let dir = tempfile::tempdir().unwrap();
        let p = dir.path().join(DB_FILE_NAME);
        {
            let db = Db::open(&p).unwrap();
            db.add(&input("A", "x")).unwrap();
        }
        {
            let c = Connection::open(&p).unwrap();
            c.pragma_update(None, "user_version", SCHEMA_VERSION + 5).unwrap();
        }
        assert!(matches!(Db::open(&p), Err(Error::TooNew { .. })));

        // A file at user_version 0 is treated as fresh and migrated without a backup.
        let p2 = dir.path().join("old.db");
        {
            let c = Connection::open(&p2).unwrap();
            c.execute_batch("CREATE TABLE junk(x)").unwrap();
        }
        let db = Db::open(&p2).unwrap();
        assert!(db.list(false).unwrap().is_empty());
        assert!(!dir.path().join("old.db.bak-v0").exists());
    }

    #[test]
    fn relocate_copies_then_reuses_existing() {
        let dir = tempfile::tempdir().unwrap();
        let a = dir.path().join("a");
        let b = dir.path().join("b");
        let db = Db::open(a.join(DB_FILE_NAME)).unwrap();
        db.add(&input("Moved", "me")).unwrap();

        let target = db.relocate(&b).unwrap();
        assert_eq!(target, b.join(DB_FILE_NAME));
        let moved = Db::open(&target).unwrap();
        assert_eq!(moved.list(false).unwrap()[0].title, "Moved");

        // Changes in the new library must not be overwritten by a second relocate.
        moved.add(&input("Extra", "me")).unwrap();
        drop(moved);
        db.relocate(&b).unwrap();
        assert_eq!(Db::open(&target).unwrap().list(false).unwrap().len(), 2);
        // Relocating to the same folder is a no-op.
        assert_eq!(db.relocate(&a).unwrap(), a.join(DB_FILE_NAME));
        assert!(a.join(DB_FILE_NAME).exists(), "original is never deleted");
    }

    #[test]
    fn migrates_v1_library_to_v2_with_backup_and_unique_uids() {
        let dir = tempfile::tempdir().unwrap();
        let p = dir.path().join(DB_FILE_NAME);
        {
            // Build a v1 library exactly as v0.1/v0.2 of the app would have.
            let c = Connection::open(&p).unwrap();
            c.execute_batch(MIGRATIONS[0]).unwrap();
            for (t, a) in [("Dune", "Frank Herbert"), ("채식주의자", "한강"), ("Clean Code", "Robert Martin")] {
                c.execute(
                    "INSERT INTO books (title, author, created_at, updated_at) VALUES (?1, ?2, 1, 1)",
                    params![t, a],
                )
                .unwrap();
            }
            c.pragma_update(None, "user_version", 1).unwrap();
        }
        let db = Db::open(&p).unwrap();
        assert!(dir.path().join(format!("{DB_FILE_NAME}.bak-v1")).exists(), "backup before migrating");
        let books = db.list(false).unwrap();
        assert_eq!(books.len(), 3);
        let uids: std::collections::HashSet<_> = books.iter().map(|b| b.uid.clone()).collect();
        assert_eq!(uids.len(), 3, "every existing record gets its own uid");
        assert!(books.iter().all(|b| b.uid.len() == 32 && b.uid.chars().all(|c| c.is_ascii_hexdigit())));
        // Re-opening does not touch the uids.
        drop(db);
        let again: std::collections::HashSet<_> =
            Db::open(&p).unwrap().list(false).unwrap().into_iter().map(|b| b.uid).collect();
        assert_eq!(again, uids);
    }

    #[test]
    fn uid_is_unique_per_record_and_survives_edit_trash_and_relocate() {
        let dir = tempfile::tempdir().unwrap();
        let db = Db::open(dir.path().join("a").join(DB_FILE_NAME)).unwrap();
        let x = db.add(&input("X", "me")).unwrap();
        let y = db.add(&input("Y", "me")).unwrap();
        assert_ne!(x.uid, y.uid);
        let edited = db.update(x.id, &input("X2", "me")).unwrap();
        assert_eq!(edited.uid, x.uid);
        db.trash(x.id).unwrap();
        db.restore(x.id).unwrap();
        assert_eq!(db.get(x.id).unwrap().uid, x.uid);
        let moved = Db::open(db.relocate(&dir.path().join("b")).unwrap()).unwrap();
        let mut got: Vec<_> = moved.list(false).unwrap().into_iter().map(|b| b.uid).collect();
        got.sort();
        let mut want = vec![x.uid, y.uid];
        want.sort();
        assert_eq!(got, want);
    }

    #[test]
    fn format_normalisation() {
        for (raw, want) in [
            ("Physical Book", "physical"),
            ("e-book", "ebook"),
            ("E-Doc", "edoc"),
            ("PDF", "edoc"),
            ("whatever", ""),
            ("", ""),
        ] {
            assert_eq!(normalize_format(raw), want, "{raw}");
        }
    }

    /// The browser build (src/library.ts) is tested against the same files, so CSV exported on one
    /// platform imports identically on every other.
    #[test]
    fn shared_csv_fixtures_match_expected_records() {
        let dir = concat!(env!("CARGO_MANIFEST_DIR"), "/../tests/fixtures/");
        for name in ["import-basic", "import-korean-headers"] {
            let csv = std::fs::read_to_string(format!("{dir}{name}.csv")).unwrap();
            let exp: serde_json::Value =
                serde_json::from_str(&std::fs::read_to_string(format!("{dir}{name}.expected.json")).unwrap()).unwrap();
            let db = Db::open_in_memory().unwrap();
            let summary = db.import_csv(&csv).unwrap();
            assert_eq!(summary.added as u64, exp["added"].as_u64().unwrap(), "{name}: added");
            assert_eq!(summary.skipped as u64, exp["skipped"].as_u64().unwrap(), "{name}: skipped");
            let mut got: Vec<serde_json::Value> = db
                .list(false)
                .unwrap()
                .iter()
                .map(|b| {
                    serde_json::json!({
                        "title": b.title, "author": b.author, "publisher": b.publisher,
                        "tags": b.tags, "description": b.description, "format": b.format,
                    })
                })
                .collect();
            let key = |v: &serde_json::Value| v["title"].as_str().unwrap().to_string();
            got.sort_by_key(key);
            let mut want = exp["books"].as_array().unwrap().clone();
            want.sort_by_key(key);
            assert_eq!(got, want, "{name}: records");
        }
    }

    #[test]
    fn shared_fixture_without_title_and_author_columns_is_rejected() {
        let dir = concat!(env!("CARGO_MANIFEST_DIR"), "/../tests/fixtures/");
        let csv = std::fs::read_to_string(format!("{dir}import-missing-columns.csv")).unwrap();
        let err = Db::open_in_memory().unwrap().import_csv(&csv).unwrap_err();
        assert!(err.to_string().contains("CSV needs at least 'title' and 'author' columns"), "{err}");
    }

    /// `tests/fixtures/export-golden.csv` is what the desktop/Android export writes for the records in
    /// import-basic.expected.json (newest first = list order). The browser build must write the same
    /// bytes. Regenerate with `UPDATE_FIXTURES=1 cargo test -p mybooksort-core golden`.
    #[test]
    fn export_matches_shared_golden_file() {
        let dir = concat!(env!("CARGO_MANIFEST_DIR"), "/../tests/fixtures/");
        let exp: serde_json::Value =
            serde_json::from_str(&std::fs::read_to_string(format!("{dir}import-basic.expected.json")).unwrap()).unwrap();
        let db = Db::open_in_memory().unwrap();
        for b in exp["books"].as_array().unwrap().iter().rev() {
            db.add(&BookInput {
                title: b["title"].as_str().unwrap().into(),
                author: b["author"].as_str().unwrap().into(),
                publisher: b["publisher"].as_str().unwrap().into(),
                tags: b["tags"].as_array().unwrap().iter().map(|t| t.as_str().unwrap().to_string()).collect(),
                description: b["description"].as_str().unwrap().into(),
                format: b["format"].as_str().unwrap().into(),
            })
            .unwrap();
        }
        let out = db.export_csv().unwrap();
        let path = format!("{dir}export-golden.csv");
        if std::env::var("UPDATE_FIXTURES").is_ok() {
            std::fs::write(&path, &out).unwrap();
        }
        assert_eq!(out, std::fs::read_to_string(&path).unwrap());
    }
}

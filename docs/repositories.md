# Repositories

A **repository** is a place outside the library that holds what the library holds (scores, instruments, recordings, bundles, cells pages), added and removed as a device is, spoken to by an **adapter** as a device is by its driver.
This page works the idea out ([decision 040](decisions/040-repositories.md)); the format's third version, the mirror as a repository, the cells repository, editing cells pages and a SilverBullet space read where it is are built (cell-universe#37, rungs 1 to 4 and the first of 5), the rest is not yet; its open points are in [questions.md](questions.md#repositories).
The owner, 2026-12-06: "repositories (like devices). they hold scores, instruments, recordings, bundles etc. they can be read-only or editable, per-page permissions. they have a 'driver' or 'adapter' like a device that connects universe to the repository."

## A place, as a device is

The shape keeps three things apart: an item, a placement, a snapshot ([shape.md](shape.md#a-reconciler-not-a-file-browser)).
A repository adds no fourth: it is one more **place** an item can be, beside the home and the devices.

|                    | Device                                          | Repository                                                  |
| ------------------ | ----------------------------------------------- | ----------------------------------------------------------- |
| its code           | a **driver**, per device model                  | an **adapter**, per kind of store                           |
| how it is found    | by its MIDI ports' names                        | added by its address: a URL, a folder, a package at a tag   |
| its page           | `devices/<name>`, `kind: device`, its `driver`  | `repositories/<name>`, `kind: repository`, its `adapter`    |
| online             | while its port is there                         | while its address answers                                   |
| what it holds      | slots, read into a snapshot                     | pages by path, listed into a snapshot                       |
| a write            | by the tier its driver's capability has reached | by the permission its adapter reports and the person grants |
| a write's way back | a snapshot before it (decision 004)             | the repository's own history, or a snapshot before it       |

Whether a repository's pages stand in the app's lists or are there for reference is [lists.md](lists.md)'s rule: what the person may write is listed, what they only read is for reference until they crate it, make it theirs, or tick its kind on the repository's page (`lists`, decision 044).
So "where is this kick?" is answered across the home, the devices and the repositories with one question over placements, and a repository's listing is a snapshot like a device's: what it held when it was read, its placements by path.

## The adapter

An adapter is decision 015's `Side` (list with a change token, get, put, remove) and what it can do, as a driver's capabilities are:

- `list`: every path with its token (an etag, a size and time, a commit's blob id); a store that can't list (a plain web server) needs an index it publishes.
- `get`: a file's bytes; a large one fetched when asked, never all at once.
- `put` and `remove`: present only where the store takes writes; absent, the repository is read-only whatever the person grants.
- `perm(path)`: the store's own word on one page, where it has one (SilverBullet's `perm` key, `ro` or `rw`, is such a word: format.md lists it among SilverBullet's own keys).
- `pages`: how the store's files become the library's kinds, where they aren't the library's format already (below, for cells).

An adapter is pure where it can be (its mapping, its plan), its wire a link the web layer hands it, as a driver's is, so it is tested against a fake store at a desk.
In the app, an adapter is a provider as a driver is (decision 037): a repository page's blocks (what it holds, its state, its conflicts) and its actions (pull, push, sync, make a page mine) are declared by its adapter's provider, and a repository is a query's `source` as a kind is (decision 035), so a saved view can list `from repositories/cells where tags = bass`.
Credentials (a token for SilverBullet, a key for a sound archive) are kept in the browser's IndexedDB, never in a page, so a library that syncs or is shared carries none.

## Four ways a repository's pages come in

A repository is added in one of four **modes**, its page's `mode`:

| Mode       | Its pages                                              | Home holds                    | A conflict                         |
| ---------- | ------------------------------------------------------ | ----------------------------- | ---------------------------------- |
| **remote** | listed and read through the adapter, never copied      | a cache, deletable, dot-named | none: nothing is held twice        |
| **pull**   | copied home, each with `source` its place there        | the copies                    | a page changed on both: as 015     |
| **push**   | home's pages written there (a backup)                  | everything                    | a page changed there: as 015       |
| **sync**   | both ways, decision 015's plan as it is for the mirror | everything                    | merged key by key, else left named |

The desktop mirror of decision 015 is then a repository: adapter `folder`, mode `sync`, the whole library its scope; nothing about it changes but where its settings live.
A repository may be scoped to a part of the library (`scope: cells/`) and to a part of itself (`at: fragments/`).

## Names and links

A remote repository's pages are named under its page, as a device's held things sit under it in the tree: `repositories/cells/fragments/bass/01-root-bass`.
A page at home links to one there by that name, `source: "[[repositories/cells/fragments/bass/01-root-bass]]"`, and a page pulled home keeps it as its `source`.
SilverBullet resolves such a link only if the space holds the file; whether its federation (links of the form `[[!host/page]]`, read from memory, to check against a pinned version) is the better spelling is open.

## Permissions

A page's permission is the least of three:

1. **The adapter's**: no `put`, nothing is written; `perm: ro` on a page, that page isn't.
2. **The repository's grant**, on its page: `access: read` (the default) or `write`, and `editable`, a list of paths that may be written where the rest may not (`editable: [pieces/]`).
3. **What a page is**: a page an adapter made from a file that isn't a page (a cells folder's crate, below) is read-only, since there is nothing to write it back to.

Editing a page that is read-only makes it the person's: it is copied home, its `source` its place there, as an edit is made on a clone ([decision 019](decisions/019-edits-on-a-clone.md)).
A cells fragment copied so takes a new `id`, since cells refuses a layer that files a seed's id (decision 039's `left`).

## The cells repository, the first

yggi/cells is the first repository a person adds: its seed of fragments and its examples, at a tag.

- **Its address** is a tag of `github:yggi/cells`; the tag the app already pins (`@yggi/cells` v0.35.1) is there with no network, and another tag is listed by GitHub's git trees API and read from its raw files when the person asks for one, kept in the home's `.repositories/`.
- **Its adapter, `cells`**, maps cells' files to the library's kinds, reading each with cells itself, never here (decision 003):

| In cells                                       | In the library                                                               |
| ---------------------------------------------- | ---------------------------------------------------------------------------- |
| `examples/*.md` (100 pieces)                   | cells pages read as scores, their own `tags` kept                            |
| `fragments/<folder>/*.md` (234 fragments)      | cells pages, the folder's facet their tag (`bass`, `meter`)                  |
| `fragments/instruments/`, `fragments/modules/` | cells pages the person may take as instruments and processors (decision 003) |
| a folder                                       | a crate of its pages, made by the adapter, read-only                         |
| a document of fragments (a bank, cells' 082)   | a bundle of its parts (`banks/<name>`), each part a page under its document  |

- **Read-only, all of it**: the seed is cells' (decision 008); a fragment or a piece the person wants to change is copied home, made theirs, as above.
- **The person's own fragments and pieces stay home** (decision 039), filed as cells' learned layer, and editable.

What "editable" means for a cells page is the one point here that moved an earlier decision: decision 003 kept writing and playing pieces in Cell studio.
Three steps, each its own decision, from least to most; the owner chose the second ([decision 041](decisions/041-cells-text-edited-here.md)):

1. **Cell studio opens a library page**: a link from a cells page to Cell studio with the page's text, and back; nothing of the studio here.
2. **Done: the text edited here, cells reading it**: a text field with cells' own diagnostics on each change and Hear, through the worker of decision 039; the language is still only cells'.
3. **The studio's views here**: Cell studio's graph and wheels drawn by cell-ui (whose roadmap has "Cell studio's wheels"), so a studio sits in cell-universe as the sample editor does.

## SilverBullet: sync and backup

A SilverBullet space is a repository of adapter `silverbullet` over its HTTP API, as decision 005 and decision 015 foresaw (a remote "a folder first, SilverBullet's HTTP API second").
Built against SilverBullet 3.0.1 ([decision 058](decisions/058-a-local-stack-and-silverbullet-as-a-repository.md)): the local stack serves the app and the space on one origin, so the app reads it with the person's own sign-in.

- Done: in mode **remote**, its pages are read where they are, nothing copied, a page's file fetched when wanted and kept: another space of the server, at `/spaces/<name>`.
- Done: the space the app is served beside is the library's **backend**, synced both ways by decision 015's plan, attachments left there until wanted ([decision 060](decisions/060-silverbullet-keeps-the-library-where-the-app-is-served-beside-it.md)).
- A repository space in **pull**, **push** and **sync**, decision 015's plan as it is: a change wins over a deletion, a page merged key by key, any other file changed on both sides a conflict left named; an empty listing refused, a plan that deletes shown first.
- Its per-page permission is SilverBullet's own.
- Its API is tested against a pinned version before a byte is written to a space (decision 005).

## A universe shared

A person's library offered to others is a repository: adapter `universe`, read-only to them.

- Kept on SilverBullet, it is that adapter with someone else's address.
- Published as files (GitHub Pages, any static host), it needs what a plain server can't give, a listing: an index the person's app writes when it publishes, each path with its hash.
- What is shared is chosen: a crate or a folder, never the whole library by default; credentials never travel, since they aren't in pages.

## Web sources

Other public sources are read-only repositories, each an adapter mapping what it offers to recordings, scores and instruments:

- **Strudel's sample maps** (`strudel.json`: a name to a list of files under a `_base`), which cells' sounds already sit beside, and the folders they name on GitHub.
- **A folder on GitHub**: any public repository of samples or MIDI files, listed through GitHub's API, read through its raw files.
- **A sound archive with an API and a key** (Freesound), its key kept as credentials are.

A web source is fetched from the browser, so it must allow other sites to read it (CORS); one that doesn't can't be a repository without a server between, which cell-universe doesn't have.
What a web source holds is untrusted: an adapter reads data and runs none of it, and a cells plugin-fragment from a repository runs only in the worker cells' own rules give it (cells decision 085).

## The order

Each step is useful alone:

1. **Done:** the concept agreed, the words in the hub's glossary, and the format's third version: `kind: repository`, its keys ([format.md](format.md#repository)).
2. **Done:** the mirror as a repository: decision 015's folder, nothing changed for the person but where it is shown and that it is added and removed in Repositories.
3. **Done: the cells repository, remote, read-only**, at the pinned tag or another: cells' examples and fragments in the tree, its page's table and queries, a seed page made the person's by copying.
4. **Done: editing cells pages**, the text edited here, cells reading each change ([decision 041](decisions/041-cells-text-edited-here.md)).
5. **SilverBullet**: done remote and read-only (decision 058); then pull, push and sync, with the API's conditional writes.
6. **A universe shared**, and read as a repository.
7. **Web sources**, Strudel's sample maps first.

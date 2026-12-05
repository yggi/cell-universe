# The library's format, version 1

How a library is laid out on disk, so that cell-universe, SilverBullet, cells and a person with a text editor all read it the same way ([decision 005](decisions/005-the-library-is-a-folder-of-pages.md)).
The reader is `src/core/format/` and its tests; `fixtures/library-v1/` is a library holding every kind of page, which the tests read.

## A library is a folder of pages

- A **page** is a markdown file: an optional frontmatter between two lines `---`, then prose.
- The frontmatter is YAML in **cells' subset** (cells `src/repository/yaml.ts`, lifted as `src/core/format/yaml.ts`): block maps and lists, plain or quoted scalars, numbers, booleans, `null`, flow lists of scalars; no comments, anchors, tags or block scalars.
  Any YAML parser reads the subset as it is meant, SilverBullet's among them.
- A page's **name** is its path from the library's root without `.md`, as SilverBullet names it: `samples/drums/kick-808`.
- A page links to another by its name (`device: devices/ep-133`), and to its attachment by the file's name beside it.
- The folders below are a convention for people; what a page is comes from its frontmatter, never its folder.

```
universe.md        the library's own page: its format and name
samples/           samples, each a page beside its sound file
patches/           patches of an engine, each a page beside its file
cells/             cells fragments and pieces, as cells writes them
configs/           configurations: panels, CC maps, templates
devices/           the devices, one page each
snapshots/         what a device held when it was read
sets/              projects, packs and other collections
```

## The library's page

`universe.md` says which format the folder is in:

```yaml
format: cell-universe/1
name: Studio
```

A reader refuses a library whose `format` it doesn't know, and names it.

## The kinds

A page's `kind` says what it is: `sample`, `patch`, `project`, `config`, `device`, `snapshot` or `set`.
A page with no `kind` and a ` ```cells ` block is a **cells page**: a **fragment** when its frontmatter has an `id`, else a **piece** (cells decisions 047 and 082).
A cells page is stored exactly as cells writes it; cell-universe reads keys cells already keeps (`title`, `tags`) and adds none cells would need ([decision 008](decisions/008-the-users-fragments-live-here.md)).
Any other page is **prose**: kept, linked, shown, and never an item.

### Keys every kind may have

| Key       | Value                                               |
| --------- | --------------------------------------------------- |
| `kind`    | the kind, required                                  |
| `title`   | a name for people; the page's name when absent      |
| `tags`    | a list of words                                     |
| `created` | when it entered the library, a quoted ISO 8601 time |
| `source`  | where it came from: free text, or a page's name     |

Any other key is kept as it is written: a person's or another tool's metadata.

### `sample`

| Key                                  | Value                                                                                                                                                                               |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `attachment`                         | the sound file beside the page, required                                                                                                                                            |
| `hash`                               | `sha256:` and the hex digest of the attachment's bytes, required                                                                                                                    |
| `rate`, `channels`, `bits`, `frames` | the file's own format, numbers, as read when imported                                                                                                                               |
| `recipe`                             | the edits, applied when a rendition is made, never to the file: `start` and `end` (frames), `gain` (dB), `fadeIn` and `fadeOut` (frames), `reverse` and `normalise` (true or false) |

### `patch`

| Key          | Value                                                                       |
| ------------ | --------------------------------------------------------------------------- |
| `engine`     | the engine it is for, a driver's word: `circuit`, `dx7`, `zoom-ms`, `logue` |
| `attachment` | the patch's file in its engine's own format, required                       |
| `hash`       | as for a sample, required                                                   |

A cells instrument is a cells page, not a patch page: its engine is cells.

### `project`

| Key          | Value                                                   |
| ------------ | ------------------------------------------------------- |
| `format`     | what reads it, a driver's word: `circuit-tracks-ncs`    |
| `attachment` | the project's file in its device's own format, required |
| `hash`       | as for a sample, required                               |

A device's song or session state, kept as its file; opaque unless a driver reads it.

### `config`

| Key                  | Value                                                     |
| -------------------- | --------------------------------------------------------- |
| `scheme`             | what reads it: `webmidi-panel`, `cc-map`, a driver's word |
| `attachment`, `hash` | its file, if it has one; else the prose holds it          |

### `device`

| Key      | Value                                                             |
| -------- | ----------------------------------------------------------------- |
| `driver` | the driver that speaks to it, required: `ep133`, `circuit-tracks` |
| `port`   | the MIDI port's name it answers on, as webmidi's book keeps it    |

### `snapshot`

| Key          | Value                                                                                                                                          |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `device`     | the device page's name, required                                                                                                               |
| `taken`      | when it was read, a quoted ISO 8601 time, required                                                                                             |
| `placements` | a list, each a map: `slot` (the device's own address, as text, required), `item` (a hash, or a page's name), `name` (what the device calls it) |

A snapshot holds what was read, including what the library doesn't hold yet: a placement with no `item` is a slot whose contents weren't pulled.

### `set`

| Key       | Value                                                                                                                                                  |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `members` | a list of pages' names; required unless `slots` is given                                                                                               |
| `slots`   | a device's numbered slots: a map from what they hold (`samples`, `patches`, `projects`) to a list, a page's name per slot from 0, `null` an empty slot |
| `device`  | the device page's name, for a project or a pack of one device                                                                                          |

A set with `slots` and no `members` holds every page its slots name.
Slots matter where a device refers by number: a Circuit Tracks project plays the pack's patches and samples by their slots.

## Identity

- A sample, a patch and a config with an attachment are identified by `hash`: two pages with the same hash are one item, kept twice.
- A cells page is identified by cells' `e3:` identity, computed by cells and never stored (cells decision 106).
- The hash is SHA-256 of the attachment's bytes, as written; a rendition is a derived file and is never a page.
- A folder or file whose name begins with a dot is not the library's: readers skip it. `.renditions/` is cell-universe's cache of renditions ([decision 010](decisions/010-renditions.md)), deletable at any time.

## Versions

The format's version is the number after `cell-universe/` on the library's page.
A change a reader of version 1 would misread is version 2, with a migration that writes it.
A key added that a reader of version 1 keeps without reading is not a new version.

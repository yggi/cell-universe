# Lists

Every list the app shows is a query (decision 035), so what a "global" list holds is what its default query asks; this page works out which pages stand in those lists and which are there for reference, and how a list of thousands stays usable ([decision 043](decisions/043-listed-or-for-reference.md)).
The owner, 2026-12-06: "a per-repository setting handled by the adapter … for each kind the repository provides"; "are their items 'global' or 'for reference'?"; "a favorited item always appears in the global list"; "just importing the default samples from the EP133 brings hundreds of recordings"; "there are no special 'global' lists, just a bunch of (customizable) queries with smart defaults … the SilverBullet approach".

## Listed or for reference

A page is **listed** when it stands in the lists the app opens on (its kind's view, the tree's heads), and **for reference** when it is shown only where it is asked for (its repository's page, a query that names it).
It is one derived field, `listed`, that any query can test, never a key a page carries.

| Layer                    | Says                                                                                         | Built                               |
| ------------------------ | -------------------------------------------------------------------------------------------- | ----------------------------------- |
| 1. where it is           | a page at home is the person's: listed                                                       | step 1                              |
| 2. what may be written   | a repository's page the person may write is listed; one they only read is for reference      | step 1                              |
| 3. the adapter's default | the kinds an adapter lists though they are only read (`lists` on its data); cells lists none | step 1                              |
| 4. the person's choice   | a page in a crate of theirs is listed, wherever it is                                        | step 1                              |
| 5. the repository's page | the kinds this repository lists, overriding its adapter's default (`lists: [instrument]`)    | step 2, a format change: not agreed |

So the rule a person learns is one sentence: **what you may write is yours and listed; what you only read is for reference until you put it in a crate or make it yours.**
For cells it splits the seed from the person's own along read and write, as decision 040's permissions already do: the person's fragments live at home and are listed, the seed is cells' and for reference.

## Views are queries with smart defaults

A kind's view runs `<kind>s where listed group by folder`; the line above its table shows the query and offers the pages for reference beside them (`And 302 for reference`), which runs the same query without `where listed`.
A query reads every page known, the home's and its repositories', so a saved view (a note with a `query` block, decision 035) is the person's to change: `scores from repositories/cells where tags = bass`, `recordings where listed and length < 1 group by folder`.
"Save as a view" starts a note from the view's own query.
Step 2 makes the default views themselves pages the person can edit (`views/scores.md`), written on first run; that writes the library's files, so it waits for the owner's word.

## Long lists

A device's factory samples imported are the person's, so they are listed, and they are hundreds: a list must stay usable without hiding them.

- **Grouped**: a kind's view groups by folder (`group by`, any field), the groups by name; a table of more than 200 rows opens with its groups folded.
- **Drawn near the screen**: a table of more than 100 rows draws only the rows near the screen, 20 beyond it each way, two spacers standing in for the rest.
- **The tree shows the first 30** of a head or a folder, then one row, "and 1970 more", that opens the view.

Measured by `node tools/lists/e2e.mjs` on 2030 recordings: the view opens with no long task over 100 ms (the shell's own first draw is 0 to 65 ms with 30), at most 120 rows drawn, the 2000 scrolled to the end with no long task over 50 ms.

## Open

- **The words** _listed_ and _for reference_: no sibling uses them otherwise that we know; the hub's glossary takes them if one does.
- **The repository's override** (`lists:` on its page) and **views as pages** (`views/<kind>s.md`): step 2, each a change to the library's files, the owner's to agree ([cell-universe#41](https://github.com/yggi/cell-universe/issues/41)).
- **Favourites** as such: a crate is the person's choice already, so "in a crate" is the rule; a crate named Favourites needs nothing more.

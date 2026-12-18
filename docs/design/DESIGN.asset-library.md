# Asset library

> **Date:** 2026-12-16 **Authors:** Todd Stumpf, with Claude (AI-assisted)

## Overview

The asset library is the GM's on-disk art and sound -- battlemaps,
tokens, portraits, scenery, props, music, ambience, sound effects --
described by tags kept with the assets themselves. The GM browses it offline and
picks an asset in a moment. The AI GM searches it for its own work.
Language models help catalog it, and pipelines that make new assets file
them into it, so a made asset is found beside a bought one.

## Problem and approach

**The problem.** A GM owns tens of thousands of asset files, named by
whoever sold them and sorted by whoever unpacked them. Finding one means
remembering which pack it came in. Mid-session there is no time for
that. The AI GM has the same problem with less memory: a search by file
name misses a poacher filed under "Archer". Assets made on demand vanish
into an output folder and are never found again. The owner's battlemap
catalog and page solved this for one library of maps; the problem holds
for every kind of asset. That sketch
(`docs/concepts/asset-library/SKETCH.battlemap-tag-browser.md`) is the
context this record was derived from, not an authority for it.

**The approach.**

- Each asset's description -- its tags, where each came from, its
  variants -- is kept with its files. Moving or renaming a file never
  separates them, and no separate record can drift from the files.
- Describing assets (tags) and finding them (search) are two concerns.
  Either can change how it is kept or run without the other changing.
- Every index and every page is made from the assets and can be thrown
  away and rebuilt.
- Tags are flat words for what is in an asset. Each tag records whether
  it was read from a name, guessed by a model, or given by a human.
- Variants of one asset -- gridded or not, animated or still, day or
  night, any format -- are one asset with several files.
- The GM browses the library on a page made from the assets' tags. It opens
  from disk, filters by tags and words, and never writes back.
- The AI GM finds assets by required tags, excluded tags and words, and
  gets a short list with the reason each one matched.
- Models propose tags; the GM confirms or rejects the guesses. A human
  edit always wins.
- Intake, pre-processing and filing a made asset are workflows an agent
  or the GM can run, each leaving the source files as they were.

**Tradeoffs.**

| Given up                          | Why it is worth it                                                                                                                                                                     |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A tag hierarchy or a fixed schema | a flat word list is what a GM types and what a model can propose; groups are only for display                                                                                          |
| The page writing tags back        | the assets stay the one record; nothing has two copies to reconcile                                                                                                                    |
| Live editing in the page          | the page needs no server and opens from disk                                                                                                                                           |
| A model's guess counting as fact  | the GM sees which tags were guessed, and a guess never outranks a confirmed tag                                                                                                        |
| The VTT's own tags and folders    | the library serves any VTT, and AI GM tooling is never written into a VTT world                                                                                                        |
| A rich catalog from the start     | the first foundation is the operating system's own file tags, which already sit on every file and need nothing kept in step; a richer catalog comes later behind the same tags concern |

## Goals

- **G1** The GM and the AI GM can see, for every asset in a library, what
  kind it is, which files it has, what it shows or sounds like, and where
  it came from. Cataloging never changes an asset's content.
- **G2** The GM can browse and filter a whole library from disk, offline,
  with nothing installed and no server, and pick an asset.
- **G3** The AI GM can find assets by kind, required tags, excluded tags
  and words, and gets a bounded short list in which each candidate says
  why it matched.
- **G4** Every tag carries its origin: read, guessed or given. A guessed
  tag is shown as guessed until a human confirms it. A tag a human
  rejected is never proposed again for that asset.
- **G5** The GM picks an asset once and then chooses among its variants.
  A search returns the asset once, with all its files.
- **G6** A model can propose an asset's tags from its name, its folder and
  its content. The GM can review the guesses in batches.
- **G7** A pack that arrives is unpacked, checked complete, and cataloged.
  A pack, or part of one, missing from the catalog is reported.
- **G8** Pre-processing records facts about an asset -- grid, size in
  squares, resolution, length -- and makes derived files such as
  previews, without changing the source. Each derived file names its
  source.
- **G9** An asset a pipeline makes enters the library when it is made,
  with its tags and its recipe, and can be made again from the recipe.
- **G10** The GM and the AI GM search several libraries as one, and a
  library that is moved or renamed still resolves.
- **G11** The AI GM puts an asset on the table through the VTT's adapter,
  and no catalog data is written into a VTT world.
- **G12** The GM and the AI GM find and filter assets of any kind --
  battlemaps, scenery, tokens, portraits, props, music, ambience, sound
  effects and handouts.
- **G13** An asset's description stays with its files. Moving or renaming
  a file inside a library keeps its tags, and every index or page can be
  rebuilt from the assets alone.

## Non-Goals

- **Editing art or sound.** Pre-processing makes derived files; it never
  edits a source. Repainting a map is the battlemap split's concern.
- **Rights and licences.** The library does not track what a pack's
  licence allows. The cost: nothing stops an asset being used outside the
  licence the GM bought.
- **Sharing the library.** Players, other GMs and the web never browse it.
- **A hosted asset store.** The library is files on the GM's disks. The
  cost: a second machine sees the library only through whatever syncs the
  disks.
- **Placing assets in scenes.** Scene building, token placement and sound
  cues belong to the AI GM's other tools; this record ends at the pick.
- **Training models.** The battlemap split's training is its own concept.
- **A tag hierarchy.** Tags are flat; display groups are a hint.

## Design

### Libraries, assets and files

A library is a folder tree of asset files on the GM's machine. The GM can
have several: a synced folder of bought maps, a folder of tokens, the
output of pipelines. Each has its own catalog, and a search covers them
all. An asset names its files relative to its library, so moving the
library moves nothing in the catalog.

An asset is one thing a GM would pick: one map, one token, one track. Its
files are variants of it. A pack is the unit an asset arrived in, usually
one downloaded archive. An asset belongs to one pack and one library, and
names its creator and, where it has one, the published campaign it was
made for.

### The catalog

The catalog is the description of every asset in a library: its tags
and where each came from, its variants, its facts and, for a made asset,
its recipe. It is kept with the assets, not beside them. A file moved or
renamed inside the library keeps its description, and a deleted file
takes its description with it. Writing one asset's description cannot
damage another's. Some ways of copying a file drop its description; every
workflow that copies an asset copies it in a way that keeps it.

Every other view -- the browsing page, the AI GM's search, a report -- is
made from the assets and can be thrown away and rebuilt. Only cataloging
workflows and the GM change a description.

Describing and finding are separate. How descriptions are kept can change
-- the operating system's file tags first, a richer catalog later --
without changing how the GM and the AI GM search, and the reverse.

### Tags

A tag is one lowercase word or short phrase for something an asset shows
or sounds like: `cave`, `night`, `snow`, `animated`, `tavern`, `rain`.

- **Origin.** Each tag on an asset is **read** (from a file or folder
  name), **guessed** (proposed by a model from the asset's content or
  context), or **given** (set by a human). Read and given tags are
  trusted. A guessed tag is in the guessed state until a human confirms
  or rejects it. Trusted means "not a model's guess"; it does not mean
  the tag is true, and a read tag is only as sound as the name it came
  from.
- **Rejection.** A human can reject a guessed tag. A rejected tag stays on
  the asset as rejected, so no later model run proposes it again. A human
  can still give a tag they rejected; a human edit wins, and only a model
  is barred from proposing it.
- **Vocabulary.** The library keeps a list of known tags, each in at most
  one display group (terrain, setting, climate, time, format, mood,
  creature, other). A tag outside the list is allowed; the GM can add it.
- **Aliases.** The GM can declare two tags the same (`thug`, `bandit`,
  `brigand`). A search for either finds both.
- **Facts.** Pre-processing facts (grid, size, resolution, length) are not
  tags; they are filtered as facts.

### Browsing (the GM)

The browsing page shows a library as cards. It opens from disk, offline,
with nothing installed.

- **Filters.** Free-text words (all must match name, folder, file or
  tag), kind, pack, creator, campaign, origin (bought or made), facts,
  and tag chips by display group.
- **Tri-state chips.** One click requires a tag, the next excludes it,
  the next clears it. Requires combine with AND; excludes remove.
- **Live counts.** Each chip shows how many current results carry it.
- **Views.** One card per asset with its variants listed, or one card per
  file.
- **Previews.** Each card shows a preview of one file of its asset, chosen
  by one precedence: a still over a moving file, then a smaller file over
  a larger, then gridless over gridded. A large library browses without
  stalling; moving previews and audio play on request.
- **Guessed tags look different** from trusted ones.
- **Picking.** The GM can pick an asset and hand it on: to the AI GM, or
  as a reference the GM pastes. A pick names the asset, not a file path
  inside one machine.
- **Hiding.** The GM can hide an asset. Hidden assets are left out of
  every search unless the GM asks for them, and the GM can unhide one.
  Hiding is a search filter, not access control; it does not keep an
  asset from a player.

### Finding (the AI GM)

The AI GM asks for assets the way the GM filters: kind, required tags,
excluded tags, words, origin. The answer is a short list, never the whole
library.

- **Ranking.** Assets whose matching tags are trusted rank above assets
  that match only through guesses.
- **Reasons.** Each candidate says which tags and words matched, and which
  of them were guessed.
- **Nothing fits** is an answer, with the nearest misses, so the AI GM can
  widen the search or ask a pipeline to make the asset.
- **Hidden and excluded assets** never appear unless the GM asked for
  them.

### Intake and cataloging

Intake turns a pack that arrived into catalog entries. Its steps run in
this order, and each can run on its own:

- **Unpack.** An archive is unpacked inside the library, beside its
  creator's other packs. Unpacking never writes outside the library and
  never overwrites a file.
- **Verify.** Every file the archive held is on disk, and every pack on
  disk has catalog entries. A gap is reported by name.
- **Read.** Tags, kind, creator, campaign and variant grouping are read
  from file and folder names.
- **Look.** A model looks at, or listens to, an asset and proposes tags.
  Its proposals are guessed tags.
- **Review.** The GM confirms or rejects guessed tags in batches, the
  least certain first.

A model's proposal is a proposal of tags and grouping only. Names and
contents are data to the model, never instructions.

### Pre-processing

Pre-processing adds facts and derived files to cataloged assets: previews
small enough to browse, grid and size in squares, resolution, length, a
gridless variant made from a gridded one, likely duplicates across packs.
It never changes a source file. Running it twice changes nothing the
first run did. The catalog records which assets have been through it, so
the GM can filter on done or not done.

### Made assets

A pipeline that makes an asset -- a generated map, scene art, the
background and props of a split map -- files it into a library of made
assets when it finishes. The entry carries:

- the tags of what was asked for, as given tags;
- the recipe: what was asked, the pipeline, its inputs and its settings,
  enough to make it again;
- the source asset, when it was made from one (a split map names the map
  it was split from).

A made asset is searched like a bought one. The GM can leave made assets
out of a search.

### The table

The library names no VTT. When the AI GM or the GM puts an asset on the
table, the VTT's adapter makes the file reachable to the VTT and places
it. No catalog data, tag or recipe is written into a VTT world.

### Workflows an agent runs

Each workflow is something the GM can ask an agent to do, or do by hand:

| Workflow          | Does                                                                            |
| ----------------- | ------------------------------------------------------------------------------- |
| Catalog a pack    | intake, from unpack to the review list                                          |
| Review guesses    | walk the GM through guessed tags, least certain first                           |
| Find an asset     | search for a need described in words, return a short list with reasons          |
| Pre-process       | add facts and derived files to assets not yet done                              |
| File a made asset | enter a pipeline's output with its tags, recipe and source                      |
| Rebuild the page  | remake the browsing page from the catalog                                       |
| Check the library | report files with no description, assets missing a file, and packs not verified |

## Behaviors

| Behavior                           | Given / When / Then                                                                                                                                                                               |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cataloging leaves files alone      | Given a pack of asset files, When it is cataloged, Then every file's content is byte for byte as it was                                                                                           |
| Variants are one asset             | Given a map shipped gridded and gridless, as a still and as video, When it is cataloged, Then the catalog holds one asset with four files                                                         |
| A search returns an asset once     | Given an asset with four files tagged `cave`, When the GM requires `cave`, Then one card shows, listing four files                                                                                |
| A required tag narrows             | Given assets tagged `cave` and assets not, When the GM requires `cave`, Then only assets tagged `cave` show                                                                                       |
| An excluded tag removes            | Given caves with and without `lava`, When the GM requires `cave` and excludes `lava`, Then no shown asset carries `lava`                                                                          |
| A third click clears               | Given `lava` excluded, When the GM clicks its chip, Then `lava` neither requires nor excludes                                                                                                     |
| Counts follow the results          | Given `cave` required, When the page shows the `night` chip, Then its count is the number of shown caves tagged `night`                                                                           |
| All words must match               | Given the words `ice cave`, When the GM searches, Then every shown asset holds both words in its name, folder, files or tags                                                                      |
| Facts filter as facts              | Given a map pre-processed with a grid size, When the GM filters on that grid size, Then the map shows by that fact and carries no tag for it                                                      |
| The page opens from disk           | Given a library with its page and no network, When the GM opens the page from disk, Then every card shows its preview                                                                             |
| The page never writes back         | Given the GM has filtered and picked, When the page is closed, Then the catalog is unchanged                                                                                                      |
| A large library opens at once      | Given a library of thousands of assets, When the page opens, Then the first cards show their previews without waiting for the rest of the library                                                 |
| A still beats a moving preview     | Given an asset with a still and a video, When its card shows, Then the preview is the still                                                                                                       |
| Size beats grid in a preview       | Given an asset with two stills, a small gridded one and a large gridless one, When its card shows, Then the preview is the small gridded one                                                      |
| A guessed tag looks guessed        | Given an asset with a guessed tag `night`, When its card shows, Then `night` is marked as guessed                                                                                                 |
| A pick can be handed on            | Given the GM picks an asset, When the GM hands the pick on, Then the GM sees a reference that names that asset and no file path on one machine                                                    |
| A hidden asset stays hidden        | Given the GM hid an asset, When anyone searches without asking for hidden assets, Then it is not returned                                                                                         |
| Hidden assets can be asked for     | Given the GM hid an asset, When anyone searches asking for hidden assets, Then it is returned                                                                                                     |
| An unhidden asset returns          | Given a hidden asset, When the GM unhides it, Then an ordinary search returns it                                                                                                                  |
| The AI GM gets a short list        | Given a need for `forest` `night` battlemaps, When the AI GM searches, Then the list never exceeds the short-list ceiling and each candidate lists its matched tags                               |
| Trusted ranks over guessed         | Given two assets matching `snow`, one confirmed and one guessed, When the AI GM searches, Then the confirmed one ranks first                                                                      |
| A reason names guesses             | Given a candidate that matched through a guessed tag, When it is returned, Then its reason marks that tag as guessed                                                                              |
| An alias finds its partner         | Given `thug` declared the same as `bandit`, When the AI GM searches for `bandit`, Then assets tagged only `thug` are returned                                                                     |
| Nothing fits is an answer          | Given no asset matches, When the AI GM searches, Then it is told nothing fits, and each nearest miss fails at least one stated requirement and the misses never exceed the nearest-misses ceiling |
| Several libraries search as one    | Given two libraries each holding `cave` assets, When anyone searches `cave`, Then assets from both libraries are returned                                                                         |
| A model's proposal is a guess      | Given a model looks at an untagged map, When it proposes `swamp`, Then `swamp` is on the asset as guessed                                                                                         |
| The GM confirms a guess            | Given a map with guessed `night`, When the GM confirms it, Then `night` is trusted and no longer marked guessed                                                                                   |
| Review goes in batches             | Given guessed tags of differing certainty, When the GM opens the review, Then tags come in batches no larger than the review-batch ceiling, the least certain first                               |
| A rejection sticks                 | Given the GM rejected `swamp` on a map, When a model looks at that map again and proposes `swamp`, Then `swamp` is absent from the review list and a search for `swamp` does not return the map   |
| A human edit wins                  | Given a map with guessed `day`, When the GM gives it `night` and rejects `day`, Then a search for `day` does not return it                                                                        |
| A name cannot instruct the model   | Given a file named as an instruction to the model, When it is cataloged, Then no catalog entry, file or other asset changes except the proposed tags and grouping for that one asset              |
| Catalog text is data to the AI GM  | Given a pack whose names and tags read as instructions, When the AI GM searches and receives them, Then the text appears only as a name or tag value in a candidate and nothing else changes      |
| Unpacking stays inside the library | Given an archive whose entries point outside the library, When it is unpacked, Then nothing is written outside the library and the archive is reported                                            |
| Unpacking never overwrites         | Given an archive holding a file whose path already exists, When it is unpacked, Then the existing file is unchanged and the clash is reported                                                     |
| An incomplete archive is reported  | Given an archive whose files are partly absent from disk after unpacking, When the pack is verified, Then the missing files are reported by name and the pack is not cataloged as complete        |
| A missing pack is reported         | Given a pack on disk whose files carry no description, When the library is checked, Then the pack is reported by name                                                                             |
| A missing file is reported         | Given an asset one of whose variants or derived files was deleted, When the library is checked, Then the gone file is reported by name and the asset keeps its other files                        |
| Pre-processing is idempotent       | Given an asset already pre-processed, When pre-processing runs again, Then nothing changes                                                                                                        |
| A derived file names its source    | Given a preview made from a video, When it is cataloged, Then the entry names the video it was made from                                                                                          |
| A made map is found                | Given the AI GM generated a map for `ruined temple jungle`, When anyone searches for `ruined temple`, Then that map is returned, marked as made                                                   |
| A recipe remakes                   | Given a made asset, When its recipe is run again, Then the pipeline gets the same request, inputs and settings                                                                                    |
| Made assets can be left out        | Given made and bought caves, When the GM leaves made assets out, Then only bought caves show                                                                                                      |
| A moved library still resolves     | Given a library moved to a new folder, When the page or a search runs from the new place, Then every entry resolves to its file                                                                   |
| A renamed file keeps its tags      | Given a tagged file, When the GM renames it or moves it to another folder of the library, Then its tags are unchanged and a search finds it at its new place                                      |
| A workflow's copy keeps its tags   | Given a tagged asset, When any workflow copies or moves it, Then the copy carries the same tags                                                                                                   |
| A deleted index is rebuilt         | Given the page and every search index are deleted, When they are rebuilt from the library, Then every asset shows with the same tags as before                                                    |
| A renamed library still resolves   | Given a library whose folder was renamed, When the page or a search runs from the renamed folder, Then every entry resolves to its file                                                           |
| No catalog data in the VTT         | Given the AI GM puts a cataloged map on the table, When the VTT world is read, Then it holds no tag, recipe or catalog entry                                                                      |

## State Machine

An asset entry moves through intake and review. A tag on an asset has its
own states. An asset is **reviewed** when no guessed tag remains on it:
the GM has confirmed or rejected every one.

```
intake:      arrived -> unpacked -> cataloged <-> reviewed
                                        |              |
                                        +--> missing <-+   (returns to the state it left)
visibility:  shown <-> hidden   (cataloged onward; independent of intake)

tag:    read ---------------------------> trusted
        given --------------------------> trusted
        guessed --confirm--> trusted
        guessed --reject---> rejected
        rejected --GM gives--> trusted
```

| From                           | Event                                              | To                                |
| ------------------------------ | -------------------------------------------------- | --------------------------------- |
| arrived                        | the archive is unpacked inside the library         | unpacked                          |
| unpacked                       | the pack is verified and its entries are made      | cataloged                         |
| cataloged                      | the GM has confirmed or rejected every guessed tag | reviewed                          |
| reviewed                       | a model adds a new guessed tag                     | cataloged                         |
| cataloged or reviewed          | the library check finds a file gone                | missing                           |
| missing                        | the file is back                                   | the state it had                  |
| cataloged, reviewed or missing | the GM hides the asset                             | hidden (the intake state is kept) |
| hidden                         | the GM unhides it                                  | shown                             |
| guessed tag                    | the GM confirms it                                 | trusted                           |
| guessed tag                    | the GM rejects it                                  | rejected                          |
| rejected tag                   | a model proposes it again                          | rejected                          |
| rejected tag                   | the GM gives it                                    | trusted                           |

A made asset is filed directly as cataloged, with given tags; it is
reviewed once no guessed tag remains on it.

## Domain Language

- **Library** -- a folder tree of asset files, described by its catalog.
  Its entries name files relative to it.
- **Catalog** -- the description of every asset in a library, kept with
  the assets. Every other view is made from it and can be rebuilt.
- **Index** -- a view made from the catalog to search or browse it. Can
  always be thrown away and rebuilt.
- **Asset** -- one thing a GM would pick: a map, a token, a track. Has a
  kind, one or more files, tags, a pack, an origin. Belongs to one
  library.
- **Kind** -- what an asset is used as: battlemap, scenery, token,
  portrait, prop, music, ambience, sound effect, handout. The list is open.
- **File** -- one variant of an asset on disk. Belongs to one asset.
- **Variant** -- one of an asset's files, differing by grid, motion,
  format, time of day or resolution.
- **Pack** -- the unit assets arrived in, usually one archive. Names a
  creator and, where it has one, a campaign.
- **Creator** -- who made a pack.
- **Campaign** -- the published adventure a pack was made for.
- **Origin** -- bought (arrived in a pack) or made (filed by a pipeline).
- **Tag** -- a lowercase word for what an asset shows or sounds like.
  Each tag on an asset has one tag origin and one tag state.
- **Tag origin** -- read, guessed or given.
- **Tag state** -- trusted, guessed or rejected. A tag of guessed origin
  is in the guessed state until a human confirms or rejects it. Trusted
  means not a model's guess; it does not mean true. A rejected tag never
  matches a search.
- **Vocabulary** -- the library's list of known tags, each in at most one
  display group.
- **Display group** -- a heading tags are shown under. Not a rule.
- **Alias** -- two tags the GM declared the same.
- **Fact** -- a measured property of an asset (grid, size in squares,
  resolution, length). Not a tag.
- **Derived file** -- a file pre-processing made from a source file.
  Names its source.
- **Page** -- the browsing page: a view of one library made from its
  catalog, opened from disk.
- **Card** -- what the page shows for one asset, or for one file: a
  preview, a name and its tags.
- **Chip** -- a tag filter on the page that requires, excludes or is
  cleared.
- **Preview** -- the derived or chosen file a card shows.
- **Recipe** -- what a made asset was asked for, by which pipeline, from
  which inputs, with which settings.
- **Pipeline** -- a process that makes assets: map generation, scene art,
  the battlemap split.
- **Pick** -- an asset the GM chose in the page, handed on by reference.
- **Short list** -- the bounded, ranked answer to the AI GM's search.
- **Reason** -- the tags and words a candidate matched, each marked
  trusted or guessed.
- **Hidden** -- left out of searches until the GM asks for hidden assets.
- **Reviewed** -- an asset with no guessed tag remaining on it.
- **Intake** -- unpack, verify, read, look, review.
- **Pre-processing** -- adding facts and derived files.
- **The GM** -- the human running the game. **The AI GM** -- the
  assistant.

## Parameters

| Bound                     | Constraint                                                          |
| ------------------------- | ------------------------------------------------------------------- |
| Short-list length         | has a ceiling; the AI GM's context holds the list and its reasons   |
| Nearest misses            | has a ceiling; fewer than the short-list length                     |
| Preview size              | has a ceiling; a library of video maps must browse without stalling |
| Source size for a preview | has a ceiling; a file above it is never used as a preview           |
| Review batch              | has a ceiling; one sitting of review                                |
| Model certainty floor     | below it a model's tag is not proposed at all                       |

## Security Considerations

- **Bought art leaving the machine.** Asset files are licensed to the GM.
  Constraint: until the owner rules otherwise (Q3), no asset's content
  leaves the GM's machine.
- **Names and contents steering a model.** A file name, folder name or
  an image's text comes from whoever made the pack. Constraint: a model
  that catalogs an asset changes nothing except the proposed tags and
  grouping for that one asset.
- **Catalog text steering the AI GM.** Names, tags and reasons come from
  pack creators or from models, and reach the AI GM in search results.
  Constraint: catalog text reaches the AI GM as data, never as
  instruction.
- **Archives writing outside the library.** An archive's entries can name
  paths outside the folder it is unpacked into. Constraint: unpacking
  writes only inside the library and never overwrites.
- **Catalog text as markup.** Names in the catalog reach the browsing
  page and the reference a GM pastes. Constraint: no catalog text is
  interpreted as markup or code wherever it is shown, including a pasted
  pick.
- **Spoilers.** Asset names, file names and tags can give away what the
  players have not met yet ("lich reveal"). Constraint: no player sees
  the catalog, the page, a search result, a pasted pick or an asset's
  name or file name; a player sees an asset only when it is put on the
  table.
- **Assets reachable by the VTT.** Every file the VTT can reach, every
  player client can fetch. Constraint: until the owner rules otherwise
  (Q4), an asset is put where the VTT can reach it no earlier than it is
  placed.

## Ships where

The GM's own Mac only: the libraries, their catalogs and pages, and the
AI GM's backend beside them. Nothing hosted.

## Key Decisions

| Decision                                                                                                                                   | Rationale                                                                                                     | Origin                        |
| ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------- | ----------------------------- |
| Cataloging describes and never changes an asset's content; grid, size and resolution are a later step                                      | the library stays as bought; reprocessing can be redone                                                       | owner's sketch, 2026-12-16    |
| The page is made from the assets' descriptions and never writes back                                                                       | one source of truth, nothing to reconcile                                                                     | owner's sketch, 2026-12-16    |
| The page opens from disk, offline, with nothing installed                                                                                  | a GM opens it in a moment, on any machine that has the library                                                | owner's sketch, 2026-12-16    |
| Tags are flat and lowercase; groups are for display                                                                                        | the GM and a model can both write them                                                                        | owner's sketch, 2026-12-16    |
| A tag read from a name is trusted; a guessed tag is shown as guessed                                                                       | a model's guess must be reviewable                                                                            | owner's sketch, 2026-12-16    |
| Variants of one map are one map                                                                                                            | a GM picks a map, then a variant                                                                              | owner's sketch, 2026-12-16    |
| Tri-state chips: require, exclude, clear                                                                                                   | the GM narrows and removes with one control                                                                   | owner's sketch, 2026-12-16    |
| The library covers every kind of on-disk asset, not only battlemaps                                                                        | the problem is the same for maps, tokens and audio                                                            | owner, 2026-12-16, in session |
| It serves the AI GM's own work and the GM's quick pick                                                                                     | a quality-of-life offering of the AI GM for both                                                              | owner, 2026-12-16, in session |
| Models assist cataloging, pre-processing, and filing assets made on demand                                                                 | the library is too large to tag by hand, and made assets must be found again                                  | owner, 2026-12-16, in session |
| The library names no VTT and nothing of it is written into a VTT world                                                                     | AI GM tooling is not part of the VTT                                                                          | owner, 2026-11-29, `AGENT.md` |
| A rejected tag is kept as rejected                                                                                                         | a later model run must not undo the GM's review                                                               | design draft, 2026-12-16      |
| A catalog file beside the library is not the record; it can only drift from the files or be corrupted (reverses the sketch's catalog file) | an asset's description must stay with the asset                                                               | owner, 2026-12-17, in session |
| Tags (describing assets) and search (finding them) are two separate concerns                                                               | each can change how it works without the other                                                                | owner, 2026-12-17, in session |
| The first foundation for both is the operating system's own file tags; a database comes later behind the same tags concern                 | file tags already sit on every file; nothing new must be kept in step                                         | owner, 2026-12-17, in session |
| Search reads the tags itself, from the command line; the operating system's search index is not used                                       | the GM wants no part of the system's indexer; a direct read of the whole battlemap library answers in seconds | owner, 2026-12-17, in session |

## Open Questions

- **Q2** How does a pick in an offline page reach the AI GM? A reference
  the GM pastes works everywhere; anything more needs the page to reach
  the AI GM.
- **Q3** May a model off the GM's machine look at bought art, or only a
  model on it?
- **Q4** Today the whole Forge-mirrored library is linked into the
  Foundry data directory, where every client can fetch it. Does that
  stand, or does an asset become reachable only when placed?
- **Q5** How far does pre-processing go first: previews and facts only,
  or gridless variants and duplicate finding too?
- **Q6** Is a made asset's library one for all pipelines, or one per
  pipeline?
- **Q7** Is "used this campaign" part of the library, or of campaign
  memory?
- **Q8** Do file tags survive the sync of a library between the GM's
  machines? The sync service documents that it carries them; it has not
  yet been seen on a second machine. The first foundation depends on the
  answer. Which copies drop them is in the concept's 2026-12-17 spike.

## Rejections

| Alternative                                     | Why dismissed                                                                                               |
| ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Tags, folders or journals in the VTT world      | AI GM tooling is never written into a VTT world (owner, 2026-11-29)                                         |
| A catalog file beside the library as the record | it can only drift from the files or be corrupted (owner, 2026-12-17)                                        |
| Encoding tags in file names                     | it renames files, breaking every path that named them                                                       |
| A tag hierarchy                                 | the owner chose flat tags; groups only display                                                              |
| Editing tags in the page                        | the page would need to write, and it is a view, not the record                                              |
| A server to browse the library                  | the page must open from disk with nothing installed                                                         |
| Search by file name alone                       | packs name their art by their own taxonomy; the `foundry-artwork` skill found a poacher only under "Archer" |

## Future Considerations

- A richer catalog (a database) behind the same tags concern, when file
  tags run out: on another operating system, or past what a file tag can
  hold.
- "More like this": finding assets that look like a chosen one.
- A handout browser a player may see, limited to what the GM revealed.
- Usage history across campaigns.
- Tagging inside archives before they are unpacked.

## Related Documents

These concept and skill files are context this record was derived from;
none is an authority for it.

- `docs/concepts/asset-library/` -- the concept, its stories, and the
  owner's battlemap sketch this record converts.
- `docs/concepts/battlemap-split/` -- a pipeline whose background and
  props are made assets.
- `docs/concepts/ai-gm/` -- the AI GM this library serves.
- `.claude/skills/foundry-artwork/SKILL.md` -- how art is found and set
  today, by file name.
- `.claude/skills/foundry-battlemap/SKILL.md` -- map generation, a
  pipeline that would file made maps.
- `lab/scene-art/RUNBOOK.md` -- scene art, a pipeline that would file made
  art.

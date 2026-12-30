# Video ideas from Claude Code

The script project can now send **how** a video should be made, not only its words. The idea is part of the locked script: you see it before you say yes, and DualFlow follows it.

Everything is optional. A script without an idea, and every story of DualFlow's own AI, is made as before.

| Idea | In the script | What DualFlow does |
| --- | --- | --- |
| Thumbnail picture | `direction.thumbnail` (`show`, `search`) | Looks for this photo first. Before, the thumbnail always used the words of the first picture |
| Pace | `direction.pace`: `calm`, `normal`, `fast` | How long a picture stays after the first 8 seconds. The first 8 seconds are always fast |
| Camera | `picture.move`: `push`, `pull`, `panLeft`, `panRight`, `rise`, `dolly`, `still` | The camera on the first picture of that line |
| How a picture comes in | `picture.transition`: `cut`, `blur`, `zoom`, `whip`, `light`, `flash` | The change to that line. The video itself always starts with a hard cut |
| Feeling | `mood` (it was there before) | The voice and the music |
| The idea in words | `direction.idea` | Only for people: shown on the Scripts page |
| What this video tries | `direction.testing` | Only for people: to compare the views later |

Title, description, hashtags, thumbnail words and the first picture were already in the script.

## Limits

- DualFlow still finds the pictures itself on the free photo sites. No free photo fits the thumbnail idea = the search from before.
- When a moving clip carries a line, the clip's own movement is used, not `move` or `transition`.
- DualFlow does not know the views of a video, so it does not learn by itself. The script project keeps the lessons and sends better ideas.
- An idea that DualFlow does not know is an error on the Scripts page. It is never dropped without a word.

## For developers

Format: `packages/queue/src/script-format.ts`. What the render step does with it: `apps/worker/src/steps/direction.ts`. The log lines start with `[video idea]`. After a change of the format: `pnpm --filter @dualflow/queue build:tool`, and copy the tool to the script project.

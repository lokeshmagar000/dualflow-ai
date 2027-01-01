# Script door: scripts straight from Claude Code

After your yes, the Claude Code script project sends the finished scripts to the **Scripts** page itself. No copy, no paste. It also fetches the topic list, so no topic is written twice.

**The door is closed** until you set a key.

## Set it up once

1. On your Mac, in the script project, run `node tools/send.mjs setup`. It makes a new key, keeps it in that project's `.env` file and copies it.
2. Open the place where the dashboard runs and add an environment variable:
   - Name: `SCRIPT_DOOR_KEY`
   - Value: paste the key
   - Vercel: your project, **Settings**, **Environment Variables**, **Production**. Then **Deployments**, **Redeploy**.
   - Render: **dualflow-web**, **Environment**, **Save changes**.
3. In the script project, run `node tools/send.mjs topics`. It shows the topic list when everything works.

Never put the key in this repository or in a chat. The repository is public.

## What the key can do

| Can | Can not |
| --- | --- |
| Read the topic list, if the night switch is on, if Auto mode is on, and if full videos are on | Read anything else |
| Check a block of scripts | Start a video or publish |
| Add scripts to **Waiting** | Delete, or turn the switch |

While the night switch is **on**, waiting scripts become videos at night, also those from this door. So keep the key secret.

**Key lost or seen by someone?** Delete `SCRIPT_DOOR_KEY` on the host and redeploy: the door is closed at once. Then do the setup again.

## Rules

- The same checks as the Scripts page: a changed text or a missing source is refused.
- All or nothing: one script with an error = none is added.
- The same id already waits, or the same subject was used: it stops and asks you first.

## For developers

`GET /script-door` and `POST /script-door` with `Authorization: Bearer <key>`. Body: `{ "text": "<block>", "add": true, "evenIfClash": false }`. Without `add` it only checks. Rules: `apps/api/src/script-door.ts`. Address: `apps/web/src/app/script-door/route.ts`. The audit log says `script-door`.

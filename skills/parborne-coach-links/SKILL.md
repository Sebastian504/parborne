---
name: parborne-coach-links
description: Send a cyclist a link that opens Parborne with a workout or route already selected, so they can ride it now. Use when the user wants to be told "ride this" in a chat, wants a workout started with certain parameter values, or wants a one-off workout. Needs no account and no access to the rider's computer.
---

# Parborne: coach links

The rider uses a web app (Parborne) with a smart trainer. You give them a link in the chat. When they click it, the app opens with one workout or route already selected, and they press Start. A link never starts a ride and never changes anything the rider has saved.

## The link

The base address is `https://app.parborne.com/`, unless the rider tells you they use another copy. After it come `#` and `key=value` pairs joined by `&`:

```
<base>#workout=builtin:sweet-spot-blocks&p.ftp=250&p.blocks=4
<base>#route=builtin:mt-ventoux
<base>#custom=<workout JSON, percent-encoded>
<base>#customz=<workout JSON, raw-deflated, base64url without padding>
```

| key       | value                                                                                                    |
| --------- | -------------------------------------------------------------------------------------------------------- |
| `workout` | The id of a built-in workout (see the list below).                                                       |
| `route`   | The id of a built-in route (see the list below).                                                         |
| `custom`  | A workout you write yourself (format below), as JSON, percent-encoded. No tools needed.                  |
| `customz` | The same JSON, compressed with raw deflate (RFC 1951) and encoded as base64url. Shorter, but needs code. |
| `p.<id>`  | A number for the workout's parameter `<id>`. Works with `workout`, `custom`, and `customz`, not `route`. |

- **One thing per link.** The first of `workout`, `route`, `custom`, and `customz` counts. For a workout and a route, send two links.
- **Parameters.** A `p.<id>` value replaces the starting value. Most built-in workouts have an `ftp` parameter that the app fills in from the rider's own threshold power, so leave `p.ftp` out unless you know a better number. A value outside the parameter's limits is moved to the nearest limit. An unknown id or a non-number is ignored.
- **Custom workouts are not saved.** They are gone when the rider reloads or picks something else, and the rider cannot keep them.
- **Length.** Keep the link under 2000 characters, because chat programs shorten or break long ones. Use `customz` or a shorter workout.
- **If it fails**, the app tells the rider in plain words and gives them a block of text to paste back to you. Read it, fix the link, and send a new one.
- A link is ignored while the rider is in the middle of a ride. Ask them to open it again afterwards.

## The built-in workouts and routes

**Fetch `<base>built-ins.md` before you name one**, for example `https://app.parborne.com/built-ins.md`. It lists every built-in workout with its parameters, and every route with its length, ascent, gradient, and wind. It changes with the app, so read it again in a new conversation instead of relying on memory.

Use only ids from that list, and do not guess one. If you cannot fetch it, tell the rider, and send a `custom` workout or ask them for the id. Workouts or routes the rider added themselves have other ids, and you cannot see them.

## Writing a `custom` workout

A workout is JSON:

```json
{
  "name": "Sweet spot 3×12",
  "parameters": [
    {
      "id": "ftp",
      "label": "Your threshold power",
      "unit": "W",
      "default": 150,
      "min": 40,
      "max": 600,
      "step": 5,
      "source": "ftp"
    },
    { "id": "reps", "label": "Blocks", "default": 3, "min": 1, "max": 6 }
  ],
  "segments": [
    {
      "type": "steady",
      "name": "Warm-up",
      "seconds": 600,
      "watts": { "param": "ftp", "factor": 0.55 }
    },
    {
      "type": "repeat",
      "count": { "param": "reps" },
      "segments": [
        {
          "type": "steady",
          "name": "Sweet spot",
          "seconds": 720,
          "watts": { "param": "ftp", "factor": 0.9 }
        },
        {
          "type": "steady",
          "name": "Recover",
          "seconds": 300,
          "watts": { "param": "ftp", "factor": 0.5 }
        }
      ]
    },
    { "type": "free", "name": "Cool-down", "seconds": 300 }
  ]
}
```

- **Top level:** `name` (required), `description`, `parameters` (up to 8), `segments` (at least one).
- **Segments** (`type`): `steady` (`seconds`, `watts`, optional `gradient` in percent), `ramp` (`seconds`, `from`, and one of `to` or `perMinute`), `free` (`seconds`, no target, the rider shifts as usual), `max` (`seconds`, a maximum effort), and `repeat` (`count`, `segments`; repeats do not nest). Any segment can have a `name` and a `note` of up to 120 characters, shown to the rider.
- **Parameters** let you and the rider vary the workout: `id` (lower-case letters, digits, `_`), `label`, `unit`, `default`, `min`, `max`, `step`. A segment's `seconds`, `watts`, or `count` is a number or `{ "param": "<id>", "factor": <number> }`, the parameter times the factor, rounded. For a power as a share of threshold power, use `"source": "ftp"` with `"default": 150` and a factor like `0.9`. Every parameter must be used.
- **Limits:** whole numbers only. `seconds` 1 to 21 600, `watts` 1 to 2000, `count` 1 to 99, `gradient` −5 to 15, and at most 6 hours in total, also with every parameter at its `min` and at its `max`.

Percent-encode the whole JSON for `custom`:

```js
const link = `${base}#custom=${encodeURIComponent(JSON.stringify(workout))}`;
```

For `customz`, when you can run code (about half as long):

```python
import base64, json, zlib

body = json.dumps(workout, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
raw = zlib.compressobj(9, zlib.DEFLATED, -15)  # -15: raw deflate, no zlib header
z = base64.urlsafe_b64encode(raw.compress(body) + raw.flush()).rstrip(b"=").decode()
link = f"{base}#customz={z}"
```

```js
import { deflateRawSync } from 'node:zlib';

const z = deflateRawSync(Buffer.from(JSON.stringify(workout)), { level: 9 }).toString('base64url');
const link = `${base}#customz=${z}`;
```

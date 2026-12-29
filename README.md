# James Epale, the walkable portfolio

A maple grove outside Nairobi. Visitors walk James through it and take 17 products apart, along with a jet engine, a globe and one exhibit for each kind of work James does. Three gates lead to other worlds: a lab where a real neural network trains in the browser, a range where you attack and defend it, and a world tour.

## Run it

    npm install
    npm run dev      # http://localhost:5178
    npm run build    # finished site in dist/

The pages are static. Booking, visitor counts and the stats page use the small functions in `api/`, which Vercel runs as they are. On your own machine Vite runs them too.

## Connect it

Copy `.env.example` to `.env.local`, or add the same names in the Vercel project settings. Everything is optional. Step by step: [docs/connect.md](docs/connect.md).

| To get | Set | Without it |
| --- | --- | --- |
| Stats at `/admin` | `ADMIN_PASSWORD`, 12 characters or more | The page stays locked |
| Visitor counts and saved call requests | `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Online, nothing is counted. On your machine it uses `.data/` |
| Calls in your Google Calendar, busy times hidden | `GOOGLE_CLIENT_EMAIL`, `GOOGLE_PROVIDER`, `GOOGLE_CALENDAR_ID` | Visitors send a request, by the site or WhatsApp |
| A WhatsApp message to you for each call | `EVOLUTION_URL`, `EVOLUTION_INSTANCE`, `EVOLUTION_KEY`, `WHATSAPP_TO` | Check `/admin`, or wait for visitors to message you |
| A confirmation from your number to visitors who leave theirs | the same four values | Visitors see the details on the page only |
| Yesterday's numbers on WhatsApp each morning, about 7:00 in Nairobi | the WhatsApp and storage values above | Look at `/admin` |
| A join link after booking | `MEETING_LINK` | You send one yourself |
| Calendly instead of the built-in window | `VITE_CALENDLY_URL` | The built-in window is used |

Google Calendar uses no secret key: Google trusts the live Vercel project directly. Call lengths and hours are in `lib/hours.js` (weekdays, 9 to 5 in Nairobi, up to 60 days ahead, at least 4 hours from now). The booking calendar only offers times that are free in the calendar, looks again every minute while it is open, and the server checks once more before it books. Delete or move a call in Google Calendar and its time is free again within a few minutes.

The booking screen also has its own page to share: `/book`, or `/book?kind=hello`, `project` or `deep`.

Visitor counting keeps daily totals only: no cookies, no names, no addresses. Every request for the front page or the booking page is added to a daily total, with known bots and link previews kept apart; nothing about who asked is saved. Browsers that ask not to be tracked appear only in that total. While you are signed in to `/admin` your own visits are left out, though opening the site from a link on another site still adds one to that total. Names, emails and WhatsApp numbers are kept only for people who ask for a call. The dashboard keeps the latest 200 calls; the same details stay in the calendar event and the WhatsApp message until James deletes them.

## Change it

| What | Where |
| --- | --- |
| Projects, titles, roles, numbers, contact links | `src/data.js` |
| The machine for each project | `src/models.js` |
| The nine role exhibits and the merry-go-round of client sites | `src/models2.js` |
| Where things stand and the path between them | `src/layout.js` |
| Panels, menu, project list | `src/ui.js`, `src/style.css` |
| Avatar, engine, globe | `src/avatar.js`, `src/engine.js`, `src/globe.js` |
| Planes, balloons, traffic, giraffes | `src/life.js` |
| The Lab, the Range, the World tour | `src/worlds.js`, panels in `src/live.js` |
| The neural network | `src/brain.js` |
| Landmarks | `src/landmarks.js`, facts in `src/places.js` |
| What James says and how he answers | `src/talk.js`, `src/ask.js` |
| Billboard artwork | `src/art.js` |
| Booking window and page | `src/book.js`, `src/book.css`, `book.html`, `api/book.js`, `api/slots.js` |
| Stats page | `src/admin.js`, `api/stats.js`, `api/track.js` |
| Page requests and bots | `middleware.js`, `lib/hits.js` |
| Morning summary | `lib/summary.js`, `api/summary.js`, its time in `vercel.json` |
| Grass, trees, falling leaves, pond | `src/flora.js`, `src/water.js` |
| Stone, bark, metal and cloth surfaces, contact shade | `src/surfaces.js` |

## Controls

WASD or arrows to walk, Shift to run, Space to jump, E or Enter to open what is in front of you, Escape to leave, T or a click on James to ask him something. Drag to look. The speaker button turns on sound, including James's voice, which is the reading voice built into the visitor's device. On a phone there is a thumb stick. The moon button switches light and dark, and the choice is remembered. Reduced motion settings are respected.

## Speed

The site watches its own frame rate and lowers resolution, grass and reflections in six steps when a device struggles. Weak graphics chips start with a lighter version.

`node scripts/shoot.mjs <folder> <scenario>` opens the site in Chrome, runs one of the checks in `scripts/scenes.mjs` and saves pictures. The dev server must be running, or set `DIST` to a folder built with `npx vite build --mode review --outDir <folder>`.

`node scripts/api-test.mjs` tests booking, counting and the login without touching real data.

## Credits

- The opening jet engine borrows its idea from [machine-skill](https://github.com/AirsupHQ/machine-skill) by AirsupHQ (MIT). The thrust and speed figures are a simplified model, not real engine data.
- Coastlines: [Natural Earth](https://www.naturalearthdata.com), public domain, through world-atlas.
- Built with three.js, GSAP and Vite. Typefaces: Bricolage Grotesque and Hanken Grotesk, both under the Open Font License.

## Gmail signature

The pictures in the email signature load from `public/signature/`. Keep those file names, or signatures in emails already sent lose their pictures. How to install and edit it: [docs/gmail-signature.md](docs/gmail-signature.md).

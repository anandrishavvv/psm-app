# PSM APP
Personal Sales Management App.

Two kinds of account, one app.

**Personal** (free or Plus): tabs Events, Talk, Profile.
- Free: text search of public events and knowledge, 10 questions a day, 7 days of history.
- Plus: voice search and voice talk (speak and listen), 500 questions a day, saved events, 1 year of history.

**Business** (14-day trial, then Starter / Business / Enterprise). Every person gets a role, and each role sees its own tabs:

| Role | Sees | Can do |
|---|---|---|
| Owner | Clients, Bookings, Vault, Events, More | everything: billing, business info, team, all data |
| Manager | Clients, Bookings, Vault, Events, More | everything except billing, business info and adding managers |
| Receptionist | Clients, Bookings, Events, More | all clients and bookings, reply, assign clients to the team |
| Worker | Clients, Bookings, Events, More | only clients assigned to them, their bookings |
| Marketing | Vault, Events, More | knowledge vault, events and the talk link. No client data |
| Viewer | Clients, Bookings, Events, More | look only, cannot change anything |

Starter allows the Worker role only. Business and Enterprise allow all roles. The permission table is in `server/roles.js`.

Plan numbers live in `server/plans.js`. Change them there.

## Start the server
Needs Node 18+ and a disk that survives restarts (Render disk, Railway volume, Fly volume, or a small VPS).

    cd server
    npm install
    npm start

| Variable | Purpose |
|---|---|
| ANTHROPIC_API_KEY | the assistant |
| TOKEN_SECRET | long random text, signs logins |
| OWNER_USER, OWNER_PASS | first owner of business 1 (created once; change the password after signing in) |
| BUSINESS_NAME | name of business 1 |
| DB_PATH | e.g. /data/psm.db |
| TIMEZONE | e.g. Asia/Kathmandu, used in reminders |
| ADMIN_KEY | lets you set a business plan after you invoice it |
| RC_WEBHOOK_AUTH | secret RevenueCat sends with each purchase event |
| META_APP_SECRET, META_VERIFY_TOKEN, WA_TOKEN, WA_PHONE_ID, PAGE_TOKEN, META_ORG_ID | WhatsApp / Messenger / Instagram for one business |

Set a business plan after payment:

    curl -X PUT https://YOUR-SERVER/admin/org-plan -H "x-admin-key: KEY" -H "content-type: application/json" -d '{"org_id":1,"plan":"business","days":365}'

## Start the app
1. Put your server address in `src/config.js` (API_URL, UPGRADE_URL).
2. `npm install` then `npx eas init` (fills the project ID in app.json, needed for push notifications).
3. Voice, push and purchases need a development build, not Expo Go: `npx expo run:android` or `npx expo run:ios`.
4. Open the app, tap "Register a business", or sign in with the owner from OWNER_USER / OWNER_PASS.

## Events search
Owner or manager: add a source in Vault (a page or PDF listing expos, summits, conventions or meetings, or pasted text), open Events, tap "Find events in my vault" and pick the topic. The server reads the dates, places and types and saves them. Mark a source or event Public to show it to every personal account. Private events are only visible to that business. "Recent" shows events from the last 30 days plus upcoming ones.
The assistant also uses events when answering ("which tourism expos are coming up?").

## Personal Plus purchases
1. Create the app on App Store Connect and Google Play Console, add one subscription product.
2. In RevenueCat: add both apps, an entitlement and an offering with that product, copy the two public SDK keys into `RC_KEYS` in `src/config.js`.
3. RevenueCat webhook URL: `https://YOUR-SERVER/webhook/revenuecat`, with authorization header equal to RC_WEBHOOK_AUTH.
The server switches the account to Plus when the store confirms payment, and back to Free when it expires.

## WhatsApp, Messenger, Instagram
Webhook URL `https://YOUR-SERVER/webhook/meta`, verify token = META_VERIFY_TOKEN, subscribe to messages. It serves one business (META_ORG_ID) and needs the Business plan. WhatsApp only allows free-text replies within 24 hours of the customer's last message.

## Release
`eas build -p android`, upload to Play Console. `eas build -p ios` then `eas submit -p ios`. Both stores want a privacy policy link and an account deletion option.

## Talk link: voice and text without the app
Every business has a public page at `https://YOUR-SERVER/b/<slug>` (shown in the app under More, "Your talk link", with a Share button).
- Post it on Facebook, Instagram (bio or stories), WhatsApp status, Google Maps, your website, or print it as a QR code (any free QR generator works).
- Visitors open it in a browser, pick a language, give a name, and ask by text. On the Business plan they can also talk and hear the answer.
- Each visitor becomes a client in the app's Clients tab (source "web") with the conversation. If the assistant can't answer, the client is flagged "Needs human" and your team gets a push notification. Staff then follow up with the phone number they left.
- Set `PUBLIC_URL` (for example https://talk.yourdomain.com) so links and Facebook previews use your own address.
- Voice uses the browser's own speech tools. It works in Chrome and Safari. Facebook's and Instagram's built-in browsers often block it, so the page falls back to text there and suggests opening in Chrome or Safari.
- Direct chat links also work with the webhooks you already set up: `https://wa.me/<number>`, `https://m.me/<page-username>`, `https://ig.me/m/<instagram-username>`.

## Comments on your posts
Owner: More, "Facebook and Instagram comments", switch on. When someone asks a question under a post, the assistant answers under the comment and can send a private message asking for their name and phone. Praise, emoji and spam are skipped, and each comment is answered once. In the Meta app, subscribe the Page to `feed` and Instagram to `comments`. This needs Meta app review for the comment and messaging permissions. Business plan.

## Contact capture and search (Business plan)
The assistant asks politely for name and phone when someone shows interest and says they are used only to follow up. Email and phone typed in a chat are saved on the client, along with interest tags and the person's name. Search finds clients by name, phone, email, tag, or by what they wrote.

## Account deletion
Personal, staff and owner accounts can delete themselves in the app (Profile or More). An owner deleting removes the whole business. Both stores require this. You still need a privacy policy page and its link in the store listings.

## Final features by plan
See PLANS.md.

## Demo mode
On the first screen, tap "Try the demo (no sign-up)". The whole app runs on sample data inside the phone: no server, no account, nothing saved. Pick Personal Free, Personal Plus, or a business role (Owner, Manager, Receptionist, Worker, Marketing, Viewer) to see exactly what that person sees. A gold bar at the top says "Demo mode" and has "Switch role".
- Sample business: Himalaya Trails (demo), with 7 clients and conversations, bookings, vault sources and events.
- Locked features behave like the real app: Free has a 10 question limit and locked voice and saved events; "Get Plus" in the demo unlocks Plus without taking payment.
- Text pasted into the Vault in the demo is really searchable by the demo assistant. Links are not actually read.
- Demo answers are in English. Voice input and spoken replies use the phone's real speech tools.
- Everything resets when you start a new demo or close the app. Demo code is `src/demo.js`; delete the "Try the demo" button in `App.js` to hide it in a release.

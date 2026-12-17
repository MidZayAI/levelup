# Level up

A gamified habit and life tracker. It's free, it runs in your browser, and it doesn't need Claude or any subscription.

It works right away in **local-only mode**, which saves to the browser you use. Follow the steps below once to put it online and sync it between your computer and phone.

---

## 1. Put it online with GitHub Pages (free)

1. Create a free account at https://github.com.
2. Click **+** (top right), then **New repository**. Name it `levelup`, set it to **Public**, and click **Create repository**.
3. On the new repository page, click **uploading an existing file**. Drag in everything inside this `levelup` folder (`index.html`, `config.js`, and the `css`, `js`, `icons` and `supabase` folders), then click **Commit changes**.
4. Go to **Settings**, then **Pages**. Under **Branch**, pick `main` and `/ (root)`, then **Save**.
5. After a minute, your app is live at `https://YOUR-USERNAME.github.io/levelup/`.

> The code is public, but your data isn't. Your data stays in your browser, or in your own Supabase database after step 2.

## 2. Turn on sync with Supabase (free)

> Already done for this copy: it syncs with the Supabase project `levelup` (in the "Level up" organization), signed in with GitHub. The steps below are for reference.

1. Create a free account at https://supabase.com and click **New project**. Pick any name and a strong database password (save it in your password manager), and choose the region closest to you.
2. When it's ready, open **SQL Editor**, then **New query**. Paste everything from `supabase/schema.sql` and click **Run**.
3. Open **Project Settings**, then **API**. Copy the **Project URL** and the **anon public** key.
4. On GitHub, open `config.js` in your repository and click the pencil to edit it. Replace `https://YOUR-PROJECT.supabase.co` and `YOUR-ANON-KEY` with the two values you copied, then **Commit changes**. The anon key is meant to be public, and the database rules only let you see your own rows.
5. Open your app, go to **Settings**, then **Create account**. Supabase emails you a confirmation link. Click it, then **Sign in** in the app.
6. Sign in with the same email on your phone. Changes sync within a few seconds, and whenever you switch back to the app.

**Heads up:** free Supabase projects pause after about a week with no activity. Daily use keeps it awake. If it does pause, click **Restore** on the Supabase dashboard. Nothing is lost, and the app keeps working offline in the meantime.

## 3. Install it like an app

- **Windows (Chrome or Edge):** open your app's URL and click the install icon at the right end of the address bar.
- **iPhone:** open it in Safari, tap **Share**, then **Add to Home Screen**.
- **Android:** open it in Chrome, tap the menu, then **Install app**.

## 4. Bring your history in

- **Your shooting sessions and workouts from v1:** go to **Settings**, then **Restore from file**, and pick `levelup-v1-history.json` (saved next to this folder).
- **Google Keep:** go to https://takeout.google.com, click **Deselect all**, tick **Keep**, and export. Unzip the download, then in **Settings** click **Import from Google Keep** and select all the `.json` files in the `Keep` folder. Shooting notes ("4/10" lines) and workout notes ("SUPERSET") come in, and everything else is skipped. Importing again won't create duplicates.

## Back up

Go to **Settings**, then **Download backup**, anytime. Do this before big changes even if you use sync.

## Running it locally

Open a terminal in this folder and run `python -m http.server 8000`, then visit http://localhost:8000. Add `?today=2026-12-21` to the address to pretend it's another day, which is handy for testing streaks and leagues.

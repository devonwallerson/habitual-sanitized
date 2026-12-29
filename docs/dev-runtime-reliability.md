# Dev Runtime Reliability

This app is most stable on Node 20.x.

## Node pin

- Required range in `package.json`: `>=20 <23`
- Team pin in `.nvmrc`: `20`

Check your runtime:

```bash
node -v
```

If you see Node 23+ or 24+, switch to 20.x before running dev/build.

## Missing chunk / module errors (`.next` corruption)

Typical symptoms:

- `Cannot find module './8948.js'`
- `Cannot find module './vendor-chunks/@supabase.js'`
- `ChunkLoadError: Loading chunk app/layout failed`
- Multiple `/_next/static/* 404` after a compile

Recovery protocol:

1. Stop the dev server.
2. Clear Next build cache:

```bash
npm run cache:reset
```

3. Restart clean:

```bash
npm run dev:clean
```

If still failing:

1. Reinstall deps:

```bash
npm ci
```

2. Start again:

```bash
npm run dev
```

## Team guidance

- Avoid switching Node major versions while `next dev` is running.
- After dependency upgrades, run `npm run cache:reset` once before first dev boot.
- For perf capture testing, enable upload in browser console:

```js
localStorage.setItem("habitual:perf-upload", "1")
```

Disable later:

```js
localStorage.removeItem("habitual:perf-upload")
```

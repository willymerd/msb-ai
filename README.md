# MSB AI (SecondNode)

MVP web app chat berbasis Next.js yang mengambil konteks dari Notion second brain dan memakai Gemini File Search untuk RAG.

## Requirements

- Node.js 18+
- Environment variables di `.env.local`:

```bash
GEMINI_API_KEY=...
GEMINI_FILE_STORE_ID=...
NOTION_API_KEY=...
NOTION_DATABASE_ID=...
```

## Run

```bash
npm install
npm run dev
```

Aplikasi berjalan di `http://localhost:3000`.

## API

- `POST /api/sync-notion`
  - Ambil semua page dari Notion DB lalu import ke Gemini File Search store.
- `POST /api/chat`
  - Body: `{ "question": "..." }`
  - Menghasilkan jawaban dengan tool File Search yang mengarah ke store kamu.

## Struktur

- `app/page.tsx` UI chat + tombol sync
- `app/api/sync-notion/route.ts` endpoint sinkronisasi
- `app/api/chat/route.ts` endpoint chat
- `lib/notion.ts` helper fetch data Notion
- `lib/gemini.ts` helper Gemini File Search + generateContent

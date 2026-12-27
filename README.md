# Petit Meme

[petit-meme.io](https://petit-meme.io/)

A library of video memes to watch, download and share, in French and English. Free to use, with a Premium plan.

What it wants to be, for whom and why: [`knowledge/`](knowledge/README.md).

## Getting started

You need Node.js 26, pnpm 12, a PostgreSQL database, and test accounts for the services that `.env.example` lists.

```bash
git clone https://github.com/viclafouch/petit-meme
cd petit-meme
pnpm install
cp .env.example .env.development   # then fill in the values
pnpm run prisma:migrate:dev
pnpm run dev
```

The end-to-end tests need none of this: they run offline, against stand-ins for every service.

To receive the Stripe events on your machine, run `stripe listen --forward-to localhost:3000/api/auth/stripe/webhook`, and put the secret it prints in `.env.development`.

## License

Private - All rights reserved

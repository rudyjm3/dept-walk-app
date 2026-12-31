# Department Walk

A phone-first web app for a department supervisor to walk aisles, record what needs work and see whether it improves. Next.js and Supabase. One supervisor, and associates with a limited view of their own aisles.

## Setup

1. Create a project at supabase.com.
2. In the SQL Editor, run the files in `supabase/migrations/` in order.
3. Authentication > Users > Add user: your email and a strong password (mark it confirmed).
4. Authentication > sign-up settings: turn off "Allow new users to sign up".
5. Copy `.env.example` to `.env.local` and fill in the project URL and publishable key.
6. `npm install`, then `npm run dev` and open http://localhost:3000.

In the app: add your departments, then aisles, then associates. Set a PIN under "Sign-in and PIN". For associates, open each one under Associates to add a login, and print the QR sign from the same screen.

## Sign-in

The password signs a device in. With a 4-digit PIN set, the app locks after 30 minutes without use, and the PIN reopens it. While locked, the database returns nothing to that sign-in. 5 wrong PINs require the password.

Associates sign in on the same screen with their LDAP and a 4-digit PIN. The supervisor gives them a temporary PIN, which they replace at first sign-in. 5 wrong tries lock the login until the supervisor unlocks it. A shared device signs them out after 5 idle minutes; their own phone stays signed in for 30 days of use.

Associates are not Supabase users and have no access to any table. Everything they read or change goes through the `associate_*` database functions, which work out who is asking from a random token and check that the aisle is theirs.

Every table has row-level security, so an account only ever sees its own data. Do not commit real names, sales figures or photos to this repository.

## Stages

- [x] 1. Sign-in, departments, aisles, associates, assignments, aisle walk form
- [x] 2. Bay view, clip strips, wing stacks and aisle map
- [x] 3. Open items, follow-up and first dashboard
- [x] 4. Associate stats (assists and packdowns) and bear tag overhead audit
- [x] 5. Sales review
- [ ] 6. Associate PDF reports, photos and offline use

## Checks

`npm test`, `npm run typecheck`, `npm run lint`, `npm run build`

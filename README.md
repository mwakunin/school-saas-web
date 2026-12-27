# school-saas-web

A Next.js app for everybody who uses the system. It has no database and no
secrets. Everything it shows and does goes through the API, [`school-saas-api`](https://github.com/mwakunin/school-saas-api),
with the same session cookie.

| Who | What they do here | Where |
| --- | --- | --- |
| Bursar | Fees and bills, payments, the M-Pesa queue, reminders, the register | a school's address |
| Teacher | Marks, results, report cards, subjects | a school's address |
| Head | All of that, and terms and classes, staff, certificates, the school's details, its M-Pesa number, the history | a school's address |
| Parent | Their own children's fees, results and report cards | a school's address |
| Operator | Adding schools, suspending them, inviting a head | `/platform` on the root domain |
| Anybody holding a printed document | Checking that it is genuine | `/verify/...` on the root domain |

`src/lib/places.ts` lists a school's pages and who each one is for.

## Running it

The API and this app run side by side:

```sh
# in school-saas-api
pnpm dev                  # the API, on http://localhost:9999
pnpm seed:demo            # once, for a school with something in it

# here
pnpm install
pnpm dev                  # http://demo.localhost:3000
```

Open it at a school's address, such as `http://demo.localhost:3000`. There is
no school at `http://localhost:3000`, only the operator's pages at `/platform`
and the check of a printed document.

Parents sign in with a code sent to their phone. Without an Africa's Talking
account, the API in development prints the code instead of sending it.

No page and no endpoint makes somebody an operator. It is done by hand, on the
database, to an account that exists:

```sql
UPDATE "user" SET role = 'superadmin' WHERE email = '...';
```

The API must have `BETTER_AUTH_URL=http://localhost:3000`, or it refuses to
sign anybody in from this address. That setting is the address people open, not
the one the API listens on. If the API runs on another port, set `API_URL` in
`.env` here.

## Checking it

```sh
pnpm lint && pnpm typecheck && pnpm test
pnpm screens              # opens every screen in Chromium at two sizes
```

`pnpm screens` needs both servers, the demo school, and Chromium or Chrome. It
looks for it at `/usr/bin/chromium`; `CHROMIUM=` and a path in front names
another. It saves pictures in
`screenshots/` and fails on anything axe finds, on a page wider than the phone,
and on text nobody could see. It sends nothing. `ONLY=marks` opens the ones
with that in their name, and `AT_ONCE=4` more of them side by side. The
operator's pages need `OPERATOR_EMAIL` and `OPERATOR_PASSWORD`, and the check of
a document needs the code of one in `DOCUMENT`.

After a change to the API's routes, run `pnpm codegen` with the API running, and
commit `src/lib/api/schema.d.ts`. If the API is not on port 9999, put `API_URL=`
and its address in front. Nothing fails if you forget: the two repositories are
not checked against each other.

## Deploying it

```sh
docker build -t school-web .
```

One image serves every school and every domain, because the app always calls the
address it was opened at. So one proxy has to send that address to both
servers, and pass on the `Host` header, which is how the API knows the school:

| Address | Goes to |
| --- | --- |
| `/api/auth/*` | the API, as it is |
| `/api/*` | the API, without the `/api` |
| `/webhooks/*` | the API, as it is, if Safaricom calls this domain |
| anything else | this app |

The QR codes on printed documents open `/verify/...` on the root domain, which is
a page of this app like the others. So the root domain needs the same rules as
the schools' addresses.

With Caddy, that is:

```caddy
example.co.ke, *.example.co.ke {
	tls {
		dns <provider> <credentials>    # a wildcard certificate needs this
	}

	handle /api/auth/* {
		reverse_proxy api:9999
	}
	handle_path /api/* {
		reverse_proxy api:9999
	}
	handle /webhooks/* {
		reverse_proxy api:9999
	}
	handle {
		reverse_proxy web:3000
	}
}
```

And for the API behind it:

- `BETTER_AUTH_URL=https://example.co.ke` and `ROOT_DOMAIN=example.co.ke`. The
  links in emails open this app at the school's own address.
- `MPESA_C2B_BASE_URL=https://example.co.ke`, if the callbacks come this way.
- `TRUST_PROXY_HOPS=1`, with the API reachable only through the proxy. Without
  it everybody shares one rate limit.

It needs a browser from about 2023 on (Chrome or Edge 111, Safari 16.4,
Firefox 128).

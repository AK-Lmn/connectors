# Plan

## Rules
1. A connector starts as a JSON file, not a server.
2. Provider keys stay in fleet's and host's vaults.
3. `write` needs the user's yes. `spend` needs the user's yes, or founder approval and budget caps for a founder business.
4. Nothing served from pages.flisk.si gets a session or a token: visitors publish their own pages there.
5. Sign-in, including Google later, belongs in login.flisk.si. So does every connect flow: a site never holds an OAuth app or client secret.

## Stages
- [x] Format and fleet file
- [x] host file
- [ ] chat reads connector files from one source
- [ ] founder runs approved tasks on fleet
- [x] GitHub and Google Maps description files
- [x] Connect GitHub accounts, read only: `login.flisk.si/start?connect=github-read` gives a site an 8-hour grant; `login.flisk.si/github/<path>` makes the read
- [ ] Move Linear's OAuth app and token table from chat into login (`connect=linear`)
- [ ] Google Maps (decide who pays for the key)
- [ ] ads, once it has code

## Open questions
- Who pays for Google Maps?
- May agents outside Flisk use these connectors in the first version?
- Whose provider account runs founder's fleet tasks?

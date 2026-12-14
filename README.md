<div align="center">

# Earth Pulse

**Live air traffic on a 3D globe, built to take water and land layers next.**

![React](https://img.shields.io/badge/React-20232A?logo=react&logoColor=61DAFB)
![MapLibre](https://img.shields.io/badge/MapLibre_GL-396CB2?logo=maplibre&logoColor=white)
![Express](https://img.shields.io/badge/Express-000000?logo=express&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-2D3748?logo=prisma&logoColor=white)
![MySQL](https://img.shields.io/badge/MySQL-4479A1?logo=mysql&logoColor=white)

<img src="docs/screenshot.jpg" alt="Earth Pulse showing live aircraft over Bangladesh with flight details in side panels" width="100%">

</div>

## What it does

- **Live map:** aircraft from public ADS-B feeds, rotated by heading and coloured by altitude
- **Search and follow:** find a flight by callsign, ICAO address or registration and keep the camera on it
- **Watchlist:** save aircraft with nicknames, notes and tags
- **Replay:** see where a watched aircraft has been
- **Traffic charts:** counts by altitude band for areas you save
- **Notifications:** get told when a watched aircraft becomes active
- **Accounts:** sign up and log in, with user and admin roles
- **Live ship positions:** AIS vessels shown on the globe with type colours and reported voyage details

## How it's built

```
React + MapLibre  ──/api──▶  Express  ──▶  public ADS-B feeds
                                │
                                └──▶  Prisma ──▶  MySQL
```

- The server remembers each feed answer for a few seconds, so visitors looking at the same region share one upstream request.
- Each map layer (Air, Water, Land) is a self-contained module that registers itself with the shared map.
- Background jobs record watched aircraft once a minute and count regional traffic every five minutes.

## Team

A three-person project for CSE471. The Air module and the shared foundation (map, accounts, layer system) are by [@sajirhtml](https://github.com/sajirhtml). The Water and Land modules are owned by the other two members.

The Water layer reads live position snapshots and selected-vessel details from [Open Waters AIS](https://openwaters.io/api/ais/). Position data refreshes for the visible area every 15 seconds; AIS may omit destination or type until a vessel reports it.

## Run it locally

You need Node.js 24+ and MySQL (XAMPP works).

```sh
git clone https://github.com/sajirhtml/earth-pulse.git
cd earth-pulse
npm install

cd server
npm install
cp .env.example .env        # then fill it in
npx prisma migrate dev
npx prisma db seed
npm run dev                 # API on http://localhost:3000
```

In a second terminal, from the project folder:

```sh
npm run dev                 # website on http://localhost:5173
```

## Docs

| Guide | For |
|---|---|
| [How the code works](docs/live-edit-guide.md) | Understanding and changing the app |
| [Deploying](docs/deploy.md) | Putting it online for free |
| [Water and Land guide](docs/water-and-land-guide.md) | Teammates building the other modules |
| [Team plan](docs/team-plan.md) | The original plan and conventions |

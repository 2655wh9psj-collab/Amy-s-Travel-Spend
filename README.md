# Amy's Travel Spend

A simple, pink-themed accommodation cost tracker.

## Features
- Add one combined accommodation amount for a whole country, or add multiple locations and bookings.
- Automatically totals accommodation by country and across the whole trip.
- Track total cost, amount paid, remaining balance and the account used for payment.
- Add and remove account labels (for example Monzo, Starling or Cash).
- Edit and delete entries.
- Saves data in the browser using local storage.

## Run locally
1. Install Node.js.
2. In this project folder, run `npm install`.
3. Run `npm run dev`.
4. Open the local URL shown in the terminal.

## Publish with GitHub and Vercel
Upload the project files to your GitHub repository, keeping the `src` folder structure. Then import the repository into Vercel. Vercel should detect Vite automatically; use `npm run build` as the build command and `dist` as the output directory.

## Important data note
This first version stores data in the browser on the device where you use it. It does not connect to bank accounts and does not sync automatically between different devices or browsers. Export/backup and cloud sync can be added in a later version.

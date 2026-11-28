BUDGETBUDDY — DAY 12 RELIABILITY UPDATE

Included:
- index.html
- css/style.css
- js/api.js
- js/script.js

WHAT CHANGED
1. Added a persistent cloud-sync indicator above the app content.
   - Shows syncing, connected, or error states.
   - Displays the last successful sync time.
   - Provides a Retry button when sync fails.
2. Added a 15-second API request timeout and clearer network/JSON error handling.
3. Added configurable API base URL support.

INSTALL
1. Back up your current frontend folder.
2. Replace index.html, css/style.css, js/api.js, and js/script.js with these files.
3. Keep your existing backend unchanged.
4. Start the backend as usual, then open the frontend.

API URL CONFIGURATION
For local development, index.html currently uses:
http://localhost:5000/api

When deploying, change the content value of:
<meta name="budgetbuddy-api-url" ...>
to your deployed backend URL ending in /api.
Alternatively, define window.BUDGETBUDDY_API_URL before js/api.js loads.

IMPORTANT
- This is a frontend reliability update; it does not change MongoDB schemas or backend routes.
- JavaScript syntax checks and ZIP integrity checks passed.
- A full browser end-to-end test has not been run in this environment. Please verify sign-in, data sync, retry, and one transaction create/edit/delete flow locally.

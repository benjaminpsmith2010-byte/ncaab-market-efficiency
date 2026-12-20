# Getting a DOI (Zenodo) — steps for Ben

A DOI is a permanent ID for the code and data, so the paper can cite an exact, frozen version. Free, about 10 minutes. You need to do the sign-ins yourself.

1. Go to zenodo.org and choose "Log in with GitHub." Approve access.
2. In Zenodo, open your profile menu → **GitHub**. Find `ncaab-market-efficiency` and flip its switch on. (Zenodo reads CITATION.cff for the title and author.)
3. On GitHub, open the repo → **Releases** → **Draft a new release**. Tag: `prereg-v2`. Title: "Pre-registration and frozen V2 model." Publish it. Do this on or before **Feb 14, 2027**, after you've read and approved the pre-registration.
4. Wait a few minutes, then refresh Zenodo's GitHub page. The release gets a DOI (looks like 10.5281/zenodo.1234567).
5. Send me the DOI and I'll add the badge to the README, the Cite box on Edge Desk, and the paper.

Every later GitHub release (e.g. `paper-v1` when you submit) gets its own DOI automatically.

Before step 3, decide on a license (MIT for the code and CC BY 4.0 for the data are common). That's your call; without one, others can read but not legally reuse it.

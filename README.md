# Extension Testing Tools

Compare Chrome extension builds on the same pages and verify that Chrome can download a correctly signed update. Run the CLI **from your extension project**. It accepts unpacked directories or release ZIPs with `manifest.json` at the root, and writes standalone HTML and JSON reports in `./reports/`.

**Developing the tool:** run `bun install --frozen-lockfile`, then `bun run test:unit`. The unit tests run locally without launching Chrome or downloading an extension.

## Install

The CLI runs on Node.js 22.12 or newer. Bun is used to develop this tool; the extension under test can use any build system.

**From this checkout, before npm publication:** run `bun install --frozen-lockfile` and `npm pack` here. In your extension project, install the resulting tarball:

```sh
npm install --save-dev /path/to/extension-testing-tools-1.0.0.tgz
npx extension-testing-tools --help
```

Once published to npm, replace the tarball path with `extension-testing-tools`. Puppeteer is included as a dependency. `profile` reuses cached Chrome for Testing or downloads it on the first run, even if your package manager skipped install scripts. No separate browser install command is needed. For offline CI, prefill `PUPPETEER_CACHE_DIR` or set `PUPPETEER_EXECUTABLE_PATH` to a compatible Chrome executable.

For a Bun workspace, run `bun add -d /path/to/extension-testing-tools-1.0.0.tgz` in the package that owns the extension. Use `bunx extension-testing-tools` in place of `npx extension-testing-tools`.

### Generate a performance config

Build your extension, then run these commands from its package directory (replace `dist` with the unpacked Chrome build):

```sh
npx extension-testing-tools init dist
npx extension-testing-tools profile
```

`init` reads `dist/manifest.json` and creates **`extension-test.config.json`** in the working directory without overwriting an existing file. It adds any declared popup and options pages. For extensions without either, it adds an example website; replace that URL with a site your extension runs on. Edit or commit this file as your performance test definition:

```json
{
  "builds": ["builds/previous", "dist"],
  "iterations": 3,
  "pages": [
    { "testTitle": "Open popup", "extensionPage": "popup.html", "readySelector": "main" }
  ]
}
```

The first build is the comparison baseline when multiple builds are listed. Configured build paths resolve relative to the config file, and `extensionPage` resolves inside each build. Use `--config path/to/file.json` to select another config. CLI arguments override environment settings, which override config defaults; for instance, `profile --iterations 1` previews the same suite once. The existing `--pages` array format still works.

## Compare the current build with an earlier one

Build the current extension normally (the examples assume its unpacked output is `dist/`). Choose **one** source for the previous build:

**A. Use the actual release ZIP.** Download it from your release page or CI artifacts. For example, from a GitHub repository with the GitHub CLI installed:

```sh
gh release download v1.2.0 --pattern 'extension-chrome.zip' --dir builds
npx extension-testing-tools profile --iterations 3 builds/extension-chrome.zip dist
npx extension-testing-tools check-update builds/extension-chrome.zip dist
```

Use your tag and asset filename. Download the **built extension**, not GitHub's automatic source archive.

**B. Rebuild a Git revision.** From anywhere in the extension repository:

```sh
npx extension-testing-tools baseline --ref HEAD^ \
  --build "npm ci && npm run build" --output dist --dest builds/previous

npx extension-testing-tools profile --iterations 3 builds/previous dist
npx extension-testing-tools check-update builds/previous dist
```

`--ref` can be a tag (`v1.2.0`), commit SHA, available branch ref, or `HEAD^` (the parent of the current commit). Use `HEAD` to compare uncommitted changes against the last commit. The command creates a detached temporary Git worktree, runs your build command from its root, copies `--output` into a **new** destination, and removes the worktree. Your working checkout is left in place. Adapt the build command and output path to that revision; omit `--build` when the unpacked extension is already committed. In shallow CI checkouts, fetch the revision and its history first.

**C. Already have two builds?** Skip retrieval and pass their paths directly, previous first. Performance comparison works even if the versions are identical. Update checks require a higher manifest version in the second build.

## Measure pages that matter to your extension

The default test loads `https://example.com/`. Copy [examples/pages.json](examples/pages.json) into your project as `pages.json`, then customize it to exercise a site where your content script runs, an extension UI, or both:

```json
[
  { "testTitle": "Load the target website", "url": "https://example.org/" },
  { "testTitle": "Open settings", "extensionPage": "options.html", "readySelector": "main" }
]
```

Replace the URL, build-relative HTML path, and optional visible selector with ones that exist in your project. The CLI discovers the installed extension ID. A selector on a website must also exist with no extension installed.

```sh
npx extension-testing-tools profile --pages pages.json --iterations 3 builds/previous dist
```

Each iteration launches a fresh headless browser, warms the page once, then measures a second navigation. Website tests also measure Chrome without an extension; internal pages run only with installed builds. With two builds, percentage changes are relative to the first. With one build and only website tests, they are relative to `no ext`.

![Example popup performance report comparing a previous build directory with a current ZIP](assets/readme/performance-report.png)

Open the `.html` file printed at the end of the run. Each cell shows the mean and its percentage change. Pink marks increases above 30%; highlighting is not a CI failure threshold. Task, script, layout and navigation times are in milliseconds; JS heap is in MB. These are warmed **page** measurements, not background-worker or user-interaction timings.

| Setting | Meaning |
| --- | --- |
| `--pages FILE` / `TEST_PAGES_PATH` | Page definitions, relative to the current working directory |
| `--iterations N` / `ITERATIONS` | Samples per page per configuration (default `10`) |
| `BASE_EXT` | Override the baseline using an exact build argument, or `no ext` for website-only tests |
| `REPORT_DIR` | Output directory for both report commands (default `reports`) |
| `HEADER`, `FILENAME` | Performance report title and filename prefix |
| `EXT_NAMES` | Alternative to positional paths: comma-separated names beneath `./extensions/` |

Flags override environment settings. The CLI also reads a local `.env`.

## View a saved report locally

Run `npx extension-testing-tools show-report` to serve the most recently modified HTML report from `REPORT_DIR` (default `./reports`) and open it in your default browser. It works with both performance and update reports, including reports generated before the package rename. Press **Ctrl+C** to stop.

```sh
npx extension-testing-tools show-report ./reports/my-run.html
npx extension-testing-tools show-report ./downloaded-reports --port 9324 --no-open
```

The viewer binds to `127.0.0.1:9323` by default. In CI or with `--no-open`, it prints the URL without launching a browser.

## Test extension updates

`check-update PREVIOUS CURRENT` starts a temporary loopback update server, signs both builds with the same test key, validates the update feed, and verifies each downloaded CRX3 signature, ID and packaged manifest. It exits nonzero on failure. To check **browser-side behavior**, such as new permission prompts or migration of saved settings:

1. Run `npx extension-testing-tools serve` and open <http://localhost:8080>.
2. Upload the older ZIP. Follow the platform-specific installation instructions in a test browser profile and set up any state you want to migrate.
3. Upload the newer ZIP to the same server. At `chrome://extensions`, enable **Developer mode**, click **Update**, and inspect the installed version, permissions and saved state.

![Local update server displaying the uploaded example extension version and installation options](assets/readme/update-server.png)

The **Serving** line reports what the server offers, not what Chrome has installed. Set `PORT` to change the port or `WRITE_KEY=1` to reuse a local `key.pem` across restarts. The UI, policy template and signing implementation are adapted from Google's Extension Update Testing Tool ([license](licenses/extension-update-testing-tool.txt)).

## CI

Install the CLI as a dev dependency and run the same commands as locally. For example, in a GitHub Actions job with Node set up, a checked-in `pages.json`, and an npm build producing `dist/`:

```yaml
- uses: actions/checkout@v4
  with:
    fetch-depth: 0
- run: npm ci && npm run build
- run: npx extension-testing-tools baseline --ref HEAD^ --build "npm ci && npm run build" --output dist --dest builds/previous
- run: npx extension-testing-tools profile --iterations 3 --pages pages.json builds/previous dist
# In release jobs, also run: npx extension-testing-tools check-update builds/previous dist
- uses: actions/upload-artifact@v4
  with:
    name: extension-reports
    path: reports/
```

Download and unzip `extension-reports` to view the HTML; use the JSON for downstream analysis. If your pipeline already uploads two unpacked builds, the [reusable workflow](.github/workflows/extension-report.yml) accepts `previous-artifact`, `candidate-artifact`, `iterations`, and an optional `pages` path in the calling repository. It runs **both** performance and update checks.

// What there is to download: the command, the editor's extension and the packages, and every release with its files and its
// notes. The notes (notes/*.md) are documents, made components and written as HTML when the site is built, as the docs are.

import type { ReactNode } from "react";
import { Box, Button, Chip, Link, Typography } from "@mui/material";
import CodeOutlinedIcon from "@mui/icons-material/CodeOutlined";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import FileDownloadOutlinedIcon from "@mui/icons-material/FileDownloadOutlined";
import { Sheet } from "./boxes.js";
import { Terminal } from "./code.js";
import { Page } from "./shell.js";
import { MONO } from "./theme.js";

const SOURCE = "https://github.com/extended-mark/extended-mark";
const RAW = "https://raw.githubusercontent.com/extended-mark/extended-mark/main";
const npm = (name: string) => `https://www.npmjs.com/package/${name}`;

export interface Release {
  version: string;
  /** The day it came out, as 2026-12-30. */
  date: string;
  summary: string;
}

/** The command for each machine, by the end of its file's name. */
const MACHINES = [
  ["darwin-arm64", "macOS, Apple silicon"],
  ["darwin-x64", "macOS, Intel"],
  ["linux-x64", "Linux, x64"],
  ["linux-arm64", "Linux, ARM"],
  ["win32-x64", "Windows, x64"],
] as const;

/** The packages on npm, by what somebody has. */
export const PACKAGES = [
  ["React", "@extended-mark/react", "@extended-mark/react-live"],
  ["Next.js", "@extended-mark/next"],
  ["Vue", "@extended-mark/vue", "@extended-mark/vue-live"],
  ["Svelte", "@extended-mark/svelte", "@extended-mark/svelte-live"],
  ["Solid", "@extended-mark/solid", "@extended-mark/solid-live"],
  ["Angular", "@extended-mark/angular", "@extended-mark/angular-live"],
  ["No framework", "@extended-mark/dom", "@extended-mark/live"],
  ["HTML, built ahead", "@extended-mark/web"],
  ["The compiler, in the browser", "@extended-mark/wasm"],
] as const;

const file = (version: string, end: string) => `${SOURCE}/releases/download/v${version}/xtmd-${version}${end}`;
const day = (date: string) => new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

function Part({ title, about, children }: { title: string; about: ReactNode; children: ReactNode }) {
  return (
    <Sheet component="section" aria-label={title} sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
      <Box>
        <Box component="h2" sx={{ typography: "h5", m: 0 }}>
          {title}
        </Box>
        <Typography color="textSecondary">{about}</Typography>
      </Box>
      {children}
    </Sheet>
  );
}

function Files({ version }: { version: string }) {
  return (
    <Box component="ul" aria-label={`Files of ${version}`} sx={{ listStyle: "none", m: 0, p: 0, display: "flex", flexWrap: "wrap", gap: 1 }}>
      {[...MACHINES.map(([end, words]) => [`-${end}.tar.gz`, words]), [".vsix", "VS Code extension"], [".wasm", "WebAssembly"]].map(([end, words]) => (
        <li key={end}>
          <Button href={file(version, end)} variant="outlined" size="small" startIcon={<FileDownloadOutlinedIcon />}>
            {words}
          </Button>
        </li>
      ))}
    </Box>
  );
}

/** `notes` are the releases' notes as they were written; in the browser they are there already, and left alone. */
export function Downloads({ all, notes }: { all: Release[]; notes: string[] }) {
  const [latest] = all;
  return (
    <Page path="/download" title="Download" about={`Extended Mark ${latest.version}, from ${day(latest.date)}. Free, and open source.`} nav={false}>
      <Box sx={{ display: "grid", gap: 2, alignItems: "start", gridTemplateColumns: { xs: "minmax(0, 1fr)", md: "repeat(2, minmax(0, 1fr))" } }}>
        <Part title="The command" about={<>Checks, formats and compiles pages. With Node, or without it.</>}>
          {[
            ["With Node", "npm i -g extended-mark"],
            ["macOS and Linux", `curl -fsSL ${RAW}/install.sh | sh`],
            ["Windows, in PowerShell", `irm ${RAW}/install.ps1 | iex`],
          ].map(([where, type]) => (
            <Box key={where}>
              <Box component="h3" sx={{ typography: "subtitle2", m: 0, mb: 0.75 }}>
                {where}
              </Box>
              <Terminal label={`Install: ${where}`} lines={[{ type }]} />
            </Box>
          ))}
          <Typography variant="body2" color="textSecondary">
            In Rust, <Link href="https://crates.io/crates/xtmd">the crate xtmd</Link> is the same compiler. Every file is listed with its release below.
          </Typography>
        </Part>
        <Box sx={{ display: "grid", gap: 2, alignContent: "start" }}>
          <Part title="VS Code" about="Colours, completion, errors as you type, and the page beside its text.">
            <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}>
              <Button href="https://marketplace.visualstudio.com/items?itemName=extended-mark.xtmd" variant="contained" startIcon={<CodeOutlinedIcon />}>
                Get the extension
              </Button>
              <Button href="https://open-vsx.org/extension/extended-mark/xtmd" variant="outlined">
                From Open VSX
              </Button>
            </Box>
          </Part>
          <Part title="Packages for your app" about="Each draws a page with your framework. A live one compiles its text in the browser too.">
            <Box component="dl" sx={{ m: 0, display: "grid", gridTemplateColumns: { xs: "minmax(0, 1fr)", sm: "minmax(0, 2fr) minmax(0, 3fr)" }, columnGap: 2, rowGap: { xs: 0.25, sm: 1 }, "& dd": { m: 0, mb: { xs: 1.25, sm: 0 } } }}>
              {PACKAGES.map(([words, ...names]) => (
                <Box key={words} sx={{ display: "contents" }}>
                  <Box component="dt" sx={{ fontWeight: 600 }}>
                    {words}
                  </Box>
                  <dd>
                    {names.map((name) => (
                      <Link key={name} href={npm(name)} sx={{ display: "block", fontFamily: MONO, fontSize: "0.875rem", overflowWrap: "anywhere", py: 0.25 }}>
                        {name}
                      </Link>
                    ))}
                  </dd>
                </Box>
              ))}
            </Box>
          </Part>
        </Box>
      </Box>
      <Box component="h2" id="releases" sx={{ typography: "h2", scrollMarginTop: 16, mt: { xs: 6, md: 8 }, mb: 1 }}>
        Releases
      </Box>
      <Typography sx={{ mb: 3, maxWidth: "60ch", color: "text.secondary" }}>What each one brought, and its files. A page written for an older one is moved by xtmd migrate.</Typography>
      <Box sx={{ display: "grid", gap: 1.5 }}>
        {all.map(({ version, date, summary }, k) => (
          // by the browser alone, so that a note opens before any script is there
          <Sheet key={version} component="article" id={`v${version}`} sx={{ p: "0 !important", scrollMarginTop: 16 }}>
            <Box component="details" open={k === 0} sx={{ "&[open] > summary > svg": { transform: "rotate(180deg)" } }}>
              <Box component="summary" sx={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) auto", alignItems: "center", gap: 2, px: { xs: 2, sm: 3 }, py: 2, cursor: "pointer", listStyle: "none", borderRadius: "14px", "&::-webkit-details-marker": { display: "none" }, "&:hover": { bgcolor: "#151b2608" } }}>
                <Box>
                  <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", columnGap: 1.5 }}>
                    <Box component="h3" sx={{ typography: "h5", m: 0 }}>
                      {version}
                    </Box>
                    <Typography component="time" dateTime={date} color="textSecondary">
                      {day(date)}
                    </Typography>
                    {k === 0 ? <Chip label="Latest" size="small" color="primary" /> : null}
                  </Box>
                  <Typography sx={{ mt: 0.5 }}>{summary}</Typography>
                </Box>
                <ExpandMoreIcon />
              </Box>
              <Box sx={{ px: { xs: 2, sm: 3 }, pb: 3, display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 3 }}>
                <Files version={version} />
                <Box data-note={version} sx={{ maxWidth: "80ch", "& .xtmd-root": { "--xtmd-font-mono-family": `${MONO} !important` } }} dangerouslySetInnerHTML={{ __html: notes[k] ?? "" }} suppressHydrationWarning />
              </Box>
            </Box>
          </Sheet>
        ))}
      </Box>
    </Page>
  );
}

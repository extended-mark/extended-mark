// The demos: the three ways to put a page on the web, each on a page of its own, and the playground's examples, working.
// The examples were made components and written as HTML when the site was built, as /built is.

import { Box, Button, Typography } from "@mui/material";
import EastIcon from "@mui/icons-material/East";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import { Material, material } from "@extended-mark/mui";
import examples from "#demos";
import { link } from "../link.js";
import { Sheet } from "./boxes.js";
import { DEMOS, Page } from "./shell.js";

export interface Example {
  id: string;
  title: string;
  description: string;
}

export function Demos({ all }: { all: Example[] }) {
  return (
    <Page path="/demos" title="See it work" about="Everything here is an Extended Mark page. Press, type and drag: it all works." nav={false}>
      <Box component="section" aria-label="Three ways to use it" sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "minmax(0, 1fr)", md: "repeat(3, minmax(0, 1fr))" } }}>
        {DEMOS.map(({ to, words, about, Icon }) => (
          <Sheet key={to} component="a" href={link(to)} sx={{ display: "grid", gridTemplateColumns: "auto minmax(0, 1fr) auto", columnGap: 1.5, alignItems: "center", color: "text.primary", textDecoration: "none", "& > :last-child": { transition: "translate 200ms" }, "&:hover > :last-child": { translate: "4px" } }}>
            <Icon color="primary" sx={{ fontSize: 30 }} />
            <Box>
              <Box component="h2" sx={{ typography: "h6", m: 0 }}>
                {words}
              </Box>
              <Typography variant="body2" color="textSecondary">
                {about}
              </Typography>
            </Box>
            <EastIcon color="primary" />
          </Sheet>
        ))}
      </Box>
      <Box component="h2" sx={{ typography: "h2", mt: { xs: 6, md: 8 }, mb: 1 }}>
        Pages to try
      </Box>
      <Typography sx={{ mb: 3, maxWidth: "60ch", color: "text.secondary" }}>Each is one short file. Open it in the playground to see how it is written, and change it.</Typography>
      <Box sx={{ columns: { md: 2 }, columnGap: 2, "& > *": { breakInside: "avoid", mb: 2 } }}>
        {all.map(({ id, title, description }) => {
          const Drawn = examples[id];
          return (
            <Sheet key={id} component="section" id={id} aria-label={title}>
              <Material>
                <Drawn components={material} page={{ theme: "LIGHT" }} />
              </Material>
              <Box sx={{ mt: 3, pt: 2, borderTop: 1, borderColor: "divider", display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 1 }}>
                <Typography variant="body2" color="textSecondary" sx={{ flex: "1 1 16ch" }}>
                  {description}
                </Typography>
                <Button href={link(`/playground?example=${id}`)} startIcon={<EditOutlinedIcon />} aria-label={`Open in the playground: ${title}`}>
                  Open in the playground
                </Button>
              </Box>
            </Sheet>
          );
        })}
      </Box>
    </Page>
  );
}

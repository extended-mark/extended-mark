// A page built ahead: xtmd-react made a component of pages/coffee.xtmd with no runtime and no IR in it (#coffee), and
// build.mjs wrote this whole page as HTML. In the browser React takes that HTML over.

import { Box, Paper, Table, TableBody, TableCell, TableRow, Typography } from "@mui/material";
import { Material, material } from "@extended-mark/mui";
import Coffee from "#coffee";
import { Page, useDark } from "./shell.js";
import { Code } from "./code.js";

function Article({ facts }: { facts: [string, string][] }) {
  const dark = useDark();
  return (
    <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "minmax(0, 1fr)", md: "minmax(0, 1fr) 20rem" }, alignItems: "start" }}>
      <Paper elevation={0} component="article" sx={{ p: { xs: 2, sm: 5 }, minWidth: 0 }}>
        <Material>
          <Coffee components={material} page={{ theme: dark ? "DARK" : "LIGHT" }} />
        </Material>
      </Paper>
      <Paper elevation={0} component="aside" sx={{ p: 3, display: "grid", gap: 2, minWidth: 0 }}>
        <Typography variant="h6" component="h2">
          What came to you
        </Typography>
        <Table size="small" data-testid="facts" sx={{ "& td, & th": { px: 0 }, "& tr:last-child > *": { borderBottom: 0 } }}>
          <TableBody>
            {facts.map(([what, much]) => (
              <TableRow key={what}>
                <TableCell component="th" scope="row">
                  {what}
                </TableCell>
                <TableCell align="right">{much}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <Typography variant="h6" component="h2">
          How it was made
        </Typography>
        <Code label="The command" text={"xtmd export docs \\\n  --engine react \\\n  --components core/press,…"} />
        <Typography variant="body2" color="textSecondary">
          The document became a React component, and this site wrote its HTML once, before anybody came.
        </Typography>
      </Paper>
    </Box>
  );
}

export function Built({ facts }: { facts: [string, string][] }) {
  return (
    <Page path="/built" title="A page that was ready before you came" about="All of it is in the HTML, drawn by Material UI when the site was built. The script that follows only moves what moves.">
      <Article facts={facts} />
    </Page>
  );
}

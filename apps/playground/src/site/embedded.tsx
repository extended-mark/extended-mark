// A page in an app: a small shop in React and Material UI whose basket is an Extended Mark document. The app holds the
// document's $state, gives it values, hears the orders it makes, and keeps the basket for later.

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Alert, Box, Button, FormControlLabel, List, ListItem, ListItemText, Paper, Stack, Switch, TextField, Typography } from "@mui/material";
import { XtmdDoc, type DocError, type Input, type Ir, type Snapshot, type XtmdDocHandle } from "@extended-mark/react";
import { Material, material } from "@extended-mark/mui";
import { report } from "../report.js";
import { Page, useDark } from "./shell.js";

type State = Record<string, Input>;

const number = (x: Input | undefined) => (x && "num" in x ? x.num : "0");

/** What is in the basket, from $state as the page gives it. */
function inBasket(state: State | undefined): string[] {
  const lines = state?.lines;
  if (!lines || !("list" in lines)) return [];
  return lines.list.flatMap((l) => {
    if (!("record" in l)) return [];
    const { name, count } = l.record.fields;
    return "text" in name && number(count) !== "0" ? [`${number(count)} × ${name.text}`] : [];
  });
}

function Part({ title, words, children }: { title: string; words: string; children: ReactNode }) {
  return (
    <Paper elevation={0} component="section" aria-label={title} sx={{ p: 3 }}>
      <Typography variant="h6" component="h2">
        {title}
      </Typography>
      <Typography variant="body2" color="textSecondary" sx={{ mb: 1.5 }}>
        {words}
      </Typography>
      {children}
    </Paper>
  );
}

function Shop({ ir }: { ir: Ir }) {
  const dark = useDark();
  const [state, setState] = useState<State>();
  const [open, setOpen] = useState(true);
  const [currency, setCurrency] = useState("€");
  const [orders, setOrders] = useState<string[]>([]);
  const [refused, setRefused] = useState<string>();
  const [kept, setKept] = useState<Snapshot>();
  const doc = useRef<XtmdDocHandle>(null);
  useEffect(() => setState(doc.current?.state()), []);
  const basket = inBasket(state);
  return (
    <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "minmax(0, 1fr)", md: "minmax(0, 1fr) 21rem" }, alignItems: "start" }}>
      <Paper elevation={0} sx={{ p: { xs: 2, sm: 4 }, minWidth: 0 }}>
        {refused === undefined ? null : (
          <Alert severity="error" data-testid="refused" onClose={() => setRefused(undefined)} sx={{ mb: 2 }}>
            Not done: {refused}.
          </Alert>
        )}
        <Material>
          <XtmdDoc
            ref={doc}
            ir={ir}
            state={state}
            components={material}
            page={{ theme: dark ? "DARK" : "LIGHT" }}
            externs={{ shop: { currency: { text: currency }, open: { bool: open } } }}
            onStateChange={(s) => {
              setState(s);
              setRefused(undefined);
            }}
            onError={(e: DocError) => {
              // a rule of the page stopped a change, the reader's or the app's: nothing of it was done
              if ((e.kind === "refused" || e.kind === "failed") && e.rule !== undefined) setRefused(e.rule);
              else report(`embedded-${e.kind}`, "message" in e && e.message ? e.message : ("code" in e && e.code) || e.kind);
            }}
            onCalls={(calls) => {
              const made = calls.filter((c) => c.call.name.endsWith("shop.order"));
              setOrders((before) => [...before, ...made.map((c, k) => `Order ${before.length + k + 1}: ${number(c.call.args[1])} things, ${number(c.call.args[0])} ${currency}`)]);
            }}
          />
        </Material>
      </Paper>
      <Stack sx={{ gap: 2 }}>
        <Part title="The app gives the page" words="Values the page can read, and never change.">
          <FormControlLabel control={<Switch checked={open} onChange={(e) => setOpen(e.target.checked)} />} label="The shop is open" />
          <TextField select size="small" label="Currency" fullWidth value={currency} onChange={(e) => setCurrency(e.target.value)} sx={{ mt: 1.5 }} slotProps={{ select: { native: true }, htmlInput: { "data-testid": "currency" } }}>
            {["€", "$", "£"].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </TextField>
        </Part>
        <Part title="The app holds its state" words="In React’s own state. Every change the page makes is checked first.">
          <List dense disablePadding data-testid="holds">
            {(basket.length ? basket : ["The basket is empty."]).map((b) => (
              <ListItem key={b} disableGutters disablePadding>
                <ListItemText primary={b} />
              </ListItem>
            ))}
          </List>
          <Stack direction="row" sx={{ gap: 1, mt: 1, flexWrap: "wrap" }}>
            <Button variant="outlined" onClick={() => setKept(doc.current?.snapshot())}>
              Keep for later
            </Button>
            <Button disabled={!kept} onClick={() => kept && doc.current?.restore(kept)}>
              Bring it back
            </Button>
          </Stack>
        </Part>
        <Part title="The app hears" words="The page calls the shop’s order, and what happens then is the app’s.">
          <List dense disablePadding data-testid="orders">
            {(orders.length ? orders : ["No orders yet."]).map((o) => (
              <ListItem key={o} disableGutters disablePadding>
                <ListItemText primary={o} />
              </ListItem>
            ))}
          </List>
        </Part>
      </Stack>
    </Box>
  );
}

export function Embedded({ ir, failed }: { ir?: Ir; failed?: string }) {
  return (
    <Page path="/embedded" title="A page in an app" about="A small shop, written in React. Its basket is an Extended Mark document, and Material UI draws both, so nothing shows where one ends.">
      {ir ? (
        <Shop ir={ir} />
      ) : (
        <Alert severity="error" data-testid="app">
          The page couldn’t be loaded: {failed}
        </Alert>
      )}
    </Page>
  );
}

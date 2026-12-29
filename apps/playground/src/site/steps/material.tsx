import { Button } from "@mui/material";
import type { ReactWidgetProps } from "@extended-mark/react";
import { str } from "@extended-mark/widgets";

const Press = ({ node, event }: ReactWidgetProps) => (
  <Button variant="contained" onClick={() => event("click")}>
    {str(node.inputs.label)}
  </Button>
);

export const components = {
  "core/press": Press,
  // "core/field", "core/slider" … the widgets you use
};

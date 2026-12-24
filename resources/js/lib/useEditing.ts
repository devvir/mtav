import { useState } from 'react';

/** Details that switch to their form in the same place (one dialog at a time), and back */
export function useEditing() {
  const [editing, setEditing] = useState(false);

  return { editing, edit: () => setEditing(true), done: () => setEditing(false) };
}

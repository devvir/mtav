import { _ } from '@/lib/translations';
import { ActionIcon, CopyButton, TextInput } from '@mantine/core';
import { IconCheck, IconCopy } from '@tabler/icons-react';

/** A link to copy, in one tap */
export function LinkField({ label, hint, link }: { label: string; hint?: string; link: string }) {
  return (
    <TextInput
      label={label}
      description={hint}
      readOnly
      value={link}
      onFocus={(event) => event.target.select()}
      rightSection={
        <CopyButton value={link}>
          {({ copied, copy }) => (
            <ActionIcon variant="subtle" onClick={copy} aria-label={_('Copy')}>
              {copied ? <IconCheck size={16} /> : <IconCopy size={16} />}
            </ActionIcon>
          )}
        </CopyButton>
      }
    />
  );
}

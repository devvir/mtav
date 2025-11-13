<script setup lang="ts">
import { cn } from '@/lib/utils';
import type { HTMLAttributes } from 'vue';

defineProps<{
  class?: HTMLAttributes['class'];
}>();
</script>

<template>
  <main :class="cn('flex flex-col flex-1 gap-4 items-start', $props.class, 'min-w-0 relative')">
    <slot />
  </main>
</template>
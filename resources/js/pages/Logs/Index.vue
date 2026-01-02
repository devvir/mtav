<script setup lang="ts">
import IndexPage from '@/components/entities/IndexPage.vue';

defineProps<{
  logs?: ApiResources<Log>;
}>();
</script>

<template>
  <div class="mx-auto max-w-3xl">
    <IndexPage entity="log" :resources="logs" card-size="full" />
  </div>
</template>

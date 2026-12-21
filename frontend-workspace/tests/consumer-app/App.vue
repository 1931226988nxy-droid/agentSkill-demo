<template>
  <KitPagePanel v-bind="panel">{{ caption }}</KitPagePanel>
</template>

<script setup>
import { KitPagePanel } from 'frontend-kit/components';
import { panel, caption } from './panel';
</script>

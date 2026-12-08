<template>
  <div
    v-if="deviceStore.bootloaderUpdateAvailable"
    class="p-4 text-sm rounded-lg alert-box space-y-3"
    role="note"
  >
    <div class="flex">
      <Info class="flex-shrink-0 inline w-5 h-5 me-3 mt-0.5" />
      <span>
        {{ $t('flash.bootloader.update_available', { tag: releaseTag }) }}
        <a
          :href="NRF52_BOOTLOADER_UPDATE_DOCS_URL"
          target="_blank"
          rel="noopener noreferrer"
          class="underline text-theme-accent"
        >{{ $t('flash.bootloader.update_guide') }}</a>
        <template v-if="deviceStore.bootloaderReleasePageUrl">
          &middot;
          <a
            :href="deviceStore.bootloaderReleasePageUrl"
            target="_blank"
            rel="noopener noreferrer"
            class="underline text-theme-accent"
          >{{ $t('flash.bootloader.release_page') }}</a>
        </template>
      </span>
    </div>

    <button
      v-if="!expanded"
      type="button"
      class="inline-flex w-[250px] justify-center items-center py-2 px-3 text-sm font-medium rounded-lg border-theme hover:bg-surface-secondary text-theme"
      @click="expanded = true"
    >
      {{ $t('flash.bootloader.update_button') }}
    </button>

    <div
      v-else
      class="space-y-3 text-theme"
    >
      <p v-if="!pickerSupported">
        {{ $t('flash.bootloader.picker_unsupported') }}
      </p>
      <template v-else>
        <p>{{ $t('flash.bootloader.step_dfu') }}</p>
        <p>{{ $t('flash.bootloader.step_pick') }}</p>
        <button
          type="button"
          class="inline-flex w-[250px] justify-center items-center py-2 px-3 text-sm font-medium rounded-lg bg-meshtastic hover:bg-white text-black disabled:opacity-60"
          :disabled="busy"
          @click="selectDrive"
        >
          {{ $t('flash.bootloader.select_drive') }}
        </button>

        <p v-if="phase.kind === 'current'">
          {{ $t('flash.bootloader.already_current', { boardId: phase.boardId, tag: releaseTag }) }}
        </p>
        <template v-else-if="phase.kind === 'resolved'">
          <p>
            {{ $t('flash.bootloader.recognized', {
              boardId: phase.boardId,
              installed: phase.installed ?? $t('flash.bootloader.unknown_version'),
              fileName: phase.image.fileName,
            }) }}
          </p>
          <p
            v-if="phase.image.overrideTarget"
            class="font-medium"
          >
            {{ $t('flash.bootloader.override_note', { board: deviceStore.$state.selectedTarget?.displayName ?? phase.image.overrideTarget }) }}
          </p>
          <button
            type="button"
            class="inline-flex w-[250px] justify-center items-center py-2 px-3 text-sm font-medium rounded-lg bg-meshtastic hover:bg-white text-black disabled:opacity-60"
            :disabled="busy"
            @click="install"
          >
            {{ $t('flash.bootloader.install') }}
          </button>
        </template>
        <p v-else-if="phase.kind === 'installing'">
          {{ $t('flash.bootloader.installing') }}
        </p>
        <p v-else-if="phase.kind === 'sent'">
          {{ $t('flash.bootloader.sent', { tag: releaseTag }) }}
        </p>
        <p
          v-else-if="phase.kind === 'failed'"
          class="font-medium"
          role="alert"
        >
          {{ phase.message }}
        </p>
      </template>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { Info } from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { useDeviceStore } from '../../stores/deviceStore'
import {
  fetchVerifiedUf2,
  NRF52_BOOTLOADER_UPDATE_DOCS_URL,
  otafixImageForBoardId,
  type OtafixImage,
  parseInfoUf2,
} from '~/utils/maintenanceUf2'
import { isDrivePickerSupported, pickUf2Drive, readInfoUf2, writeUf2 } from '~/utils/uf2Drive'

type Phase
  = | { kind: 'idle' }
    | { kind: 'resolved', boardId: string, installed: string | null, image: OtafixImage, target: string | null }
    | { kind: 'current', boardId: string }
    | { kind: 'installing' }
    | { kind: 'sent' }
    | { kind: 'failed', message: string }

const deviceStore = useDeviceStore()
const { t } = useI18n()

const expanded = ref(false)
const pickerSupported = isDrivePickerSupported()
const phase = ref<Phase>({ kind: 'idle' })
const busy = ref(false)
let drive: FileSystemDirectoryHandle | null = null

const releaseTag = computed(() => deviceStore.$state.maintenanceUf2?.otafixReleaseTag ?? '')
const selectedTarget = () => deviceStore.$state.selectedTarget?.platformioTarget ?? null

// The image depends on the selected board through targetOverrides, and this modal stays
// mounted across boards, so a new selection needs the drive read again.
watch(selectedTarget, () => {
  if (phase.value.kind === 'installing') return
  drive = null
  phase.value = { kind: 'idle' }
})

const selectDrive = async () => {
  busy.value = true
  try {
    try {
      drive = await pickUf2Drive()
    }
    catch {
      // Picker dismissed; leave whatever was shown before.
      return
    }
    phase.value = { kind: 'idle' }
    const text = await readInfoUf2(drive)
    if (text === null) {
      phase.value = { kind: 'failed', message: t('flash.bootloader.not_uf2_drive') }
      return
    }
    const info = parseInfoUf2(text)
    if (!info.boardId) {
      phase.value = { kind: 'failed', message: t('flash.bootloader.no_board_id') }
      return
    }
    const target = selectedTarget()
    const image = otafixImageForBoardId(deviceStore.$state.maintenanceUf2, info.boardId, target)
    if (!image) {
      phase.value = { kind: 'failed', message: t('flash.bootloader.unknown_board', { boardId: info.boardId }) }
    }
    else if (info.bootloaderVersion === releaseTag.value) {
      // Also how a finished install is confirmed: the drive is picked again after the restart.
      phase.value = { kind: 'current', boardId: info.boardId }
    }
    else {
      phase.value = { kind: 'resolved', boardId: info.boardId, installed: info.bootloaderVersion, image, target }
    }
  }
  catch (error) {
    console.error('Reading the UF2 drive failed:', error)
    phase.value = { kind: 'failed', message: t('flash.bootloader.read_failed') }
  }
  finally {
    busy.value = false
  }
}

const install = async () => {
  if (phase.value.kind !== 'resolved' || !drive) return
  const { image, target } = phase.value
  busy.value = true
  phase.value = { kind: 'installing' }
  let data: Blob
  try {
    data = await fetchVerifiedUf2(image.url, image.sha256)
  }
  catch (error) {
    console.error('Downloading the bootloader failed:', error)
    phase.value = { kind: 'failed', message: t('flash.bootloader.download_failed') }
    busy.value = false
    return
  }
  if (selectedTarget() !== target) {
    drive = null
    busy.value = false
    phase.value = { kind: 'failed', message: t('flash.bootloader.target_changed') }
    return
  }
  const result = await writeUf2(drive, image.fileName, data)
  drive = null
  busy.value = false
  if (result === 'failed') {
    phase.value = { kind: 'failed', message: t('flash.bootloader.write_failed') }
    return
  }
  // The bootloader resets after the last block and after a rejected one alike, so
  // neither a clean close nor a disconnect says which happened: re-reading the drive does.
  phase.value = { kind: 'sent' }
}
</script>

<template>
  <div class="space-y-6">
    <ReleaseNotes />
    <ol
      v-if="firmwareStore.canShowFlash"
      class="relative ms-3.5 mb-6 border-theme-left"
    >
      <!-- Step 1: USB Connection -->
      <li class="mb-10 ms-8">
        <span class="absolute -start-4 step-badge">
          1
        </span>
        <div class="p-4 rounded-lg shadow-sm step-card">
          <h3 class="flex items-center mb-3 text-lg font-semibold text-theme">
            {{ $t('flash.esp32.step_1_usb') }}
          </h3>
          <div class="flex p-4 text-sm rounded-lg alert-box" role="alert">
            <Info class="flex-shrink-0 inline w-5 h-5 me-3 mt-0.5" />
            <div>
              <p>{{ $t('flash.esp32.s3_instructions') }}</p>
              <p class="mt-2">{{ $t('flash.esp32.reset_alternative') }}</p>
              <button
                type="button"
                class="inline-flex items-center gap-2 mt-3 px-4 py-2 text-sm font-medium text-gray-900 bg-meshtastic rounded-lg hover:bg-green-300 focus:ring-4 focus:ring-green-800 transition-colors"
                @click="deviceStore.baud1200()"
              >
                <Cpu class="w-4 h-4" />
                {{ $t('flash.esp32.reset_button') }}
              </button>
            </div>
          </div>
        </div>
      </li>
      <!-- Step 2: Baud Rate -->
      <li class="mb-10 ms-8">
        <span class="absolute -start-4 step-badge">
          2
        </span>
        <div class="p-4 rounded-lg shadow-sm step-card">
          <h3 class="flex items-center mb-3 text-lg font-semibold text-theme">
            {{ $t('flash.esp32.step_2_baud_rate') }}
          </h3>
          <select
            v-model="firmwareStore.$state.baudRate"
            class="border text-sm rounded-lg focus:ring-green-500 focus:border-green-500 block w-full p-2.5 text-theme bg-surface-primary border-theme"
          >
            <option value="115200">115200</option>
            <option value="230400">230400</option>
            <option value="460800">460800</option>
            <option value="921600">921600</option>
          </select>
          <p class="mt-2 text-sm text-theme-muted">{{ $t('flash.esp32.slow_reliable') }}</p>
        </div>
      </li>
      <!-- Step 3: Flash Options -->
      <li class="ms-8">
        <span class="absolute -start-4 step-badge">
          3
        </span>
        <div class="p-4 rounded-lg shadow-sm step-card">
          <h3 class="flex items-center mb-3 text-lg font-semibold text-theme">
            {{ $t('flash.esp32.step_3_flash') }}
          </h3>
          
          <!-- Toggle Options -->
          <div class="flex flex-wrap gap-4 mb-4">
            <label
              v-if="canFullInstall()"
              class="relative inline-flex items-center cursor-pointer"
            >
              <input
                v-model="firmwareStore.$state.shouldCleanInstall"
                type="checkbox"
                class="sr-only peer"
              >
              <div class="w-11 h-6 bg-gray-400 dark:bg-gray-600 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-red-800 rounded-full peer peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-red-600" />
              <span class="ms-3 text-sm font-medium text-theme-muted">{{ $t('flash.esp32.full_erase') }}</span>
            </label>
            
            <label
              v-if="canInstallMui"
              class="relative inline-flex items-center cursor-pointer"
            >
              <input
                v-model="firmwareStore.$state.shouldInstallMui"
                type="checkbox"
                class="sr-only peer"
              >
              <div class="w-11 h-6 bg-gray-400 dark:bg-gray-600 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-green-800 rounded-full peer peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-green-600" />
              <img
                src="/img/Meshtastic-UI-Long.svg"
                class="h-5 ms-3"
                alt="Meshtastic UI"
              >
            </label>
            
            <label
              v-if="canInstallInkHud"
              class="relative inline-flex items-center cursor-pointer"
            >
              <input
                v-model="firmwareStore.$state.shouldInstallInkHud"
                type="checkbox"
                class="sr-only peer"
              >
              <div class="w-11 h-6 bg-gray-400 dark:bg-gray-600 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-green-800 rounded-full peer peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-green-600" />
              <span class="ms-3 text-sm font-medium text-theme-muted">{{ $t('flash.esp32.install_inkhud') }}</span>
            </label>
          </div>
          
          <!-- Warning Alert -->
          <div
            v-if="firmwareStore.$state.shouldCleanInstall"
            class="flex flex-col p-4 mb-4 text-sm text-red-400 border border-red-800 rounded-lg bg-surface-primary"
            role="alert"
          >
            <div class="flex items-center">
              <Info class="flex-shrink-0 inline w-5 h-5 me-3" />
              <span>
                {{ $t('flash.esp32.backup_warning') }}
                <span v-if="firmwareStore.$state.shouldBundleWebUI">{{ $t('flash.esp32.webui_space_warning') }}</span>
              </span>
            </div>
            <a
              href="https://meshtastic.org/docs/configuration/radio/security/#security-keys---backup-and-restore"
              target="_blank"
              class="inline-flex items-center gap-1 mt-2 text-red-400 hover:text-red-300 underline transition-colors"
            >
              <Link class="w-4 h-4" />
              {{ $t('flash.esp32.doc_guide') }}
            </a>
          </div>
          
          <p class="text-sm text-theme-muted mb-3">{{ $t('flash.esp32.process_warning') }}</p>
          
          <!-- Info Alert -->
          <div class="flex p-4 text-sm rounded-lg alert-box" role="alert">
            <Info class="flex-shrink-0 inline w-5 h-5 me-3" />
            <span>{{ $t('flash.esp32.reset_after_flash') }}</span>
          </div>
        </div>
      </li>
    </ol>
    <!-- Flash Actions -->
    <div v-if="firmwareStore.canShowFlash" class="space-y-4">
      <!-- PR build artifact download progress -->
      <div v-if="firmwareStore.$state.prDownload">
        <div class="flex justify-between mb-1">
          <span class="text-sm font-medium text-theme">{{ $t('firmware.pr.downloading', { arch: firmwareStore.$state.prDownload.arch }) }}</span>
          <span class="text-sm font-medium text-accent">{{ firmwareStore.prDownloadPercent }}%</span>
        </div>
        <div class="w-full rounded-full h-2.5 progress-track">
          <div
            class="bg-gradient-to-r from-amber-400 to-amber-600 h-2.5 rounded-full transition-all duration-300"
            :style="{ width: `${firmwareStore.prDownloadPercent}%` }"
          />
        </div>
      </div>
      <button
        v-if="showFlashButton"
        type="button"
        class="w-full text-gray-900 bg-gradient-to-r from-green-400 via-green-500 to-green-600 hover:bg-gradient-to-br focus:ring-4 focus:outline-none focus:ring-green-800 shadow-lg shadow-green-800/50 font-medium rounded-lg text-sm px-5 py-3 text-center transition-all"
        @click="flash"
      >
        {{ firmwareStore.$state.shouldCleanInstall ? $t('flash.esp32.erase_and_install') : $t('flash.esp32.update') }}
      </button>
      <button
        v-if="firmwareStore.$state.flashPercentDone > 0 && !firmwareStore.$state.isFlashing"
        type="button"
        class="w-full text-theme hover:opacity-80 focus:ring-4 focus:outline-none focus:ring-gray-600 font-medium rounded-lg text-sm px-5 py-2.5 text-center transition-colors step-card"
        @click="startOver"
      >
        {{ $t('flash.esp32.start_over') }}
      </button>
      
      <!-- Progress Bar -->
      <div v-if="firmwareStore.$state.flashPercentDone > 0">
        <div class="flex justify-between mb-1">
          <span class="text-sm font-medium text-theme">{{ $t('flash.esp32.flashing_complete') }} {{ partition }}</span>
          <span class="text-sm font-medium text-accent">{{ firmwareStore.percentDone }}</span>
        </div>
        <div class="w-full rounded-full h-2.5 progress-track">
          <div
            class="bg-gradient-to-r from-green-400 to-green-600 h-2.5 rounded-full transition-all duration-300"
            :style="{ width: firmwareStore.percentDone }"
          />
        </div>
      </div>
    </div>
    <!-- Terminal -->
    <div id="terminal" class="rounded-lg overflow-hidden relative z-10 bg-black/40" />
  </div>
</template>

<script lang="ts" setup>
import '@xterm/xterm/css/xterm.css'
import { useI18n } from 'vue-i18n'

import {
  Cpu,
  Info,
  Link,
} from 'lucide-vue-next'

import { useDeviceStore } from '../../stores/deviceStore'
import { useFirmwareStore } from '../../stores/firmwareStore'
import { useToastStore } from '../../stores/toastStore'
import { listZipEntries } from '~/utils/zipUtils'
import { canChooseMui, pinnedMui } from '~/utils/firmwareVariants'
import ReleaseNotes from './ReleaseNotes.vue'

const { t } = useI18n()

type Esp32Target = NonNullable<ReturnType<typeof useDeviceStore>['$state']['selectedTarget']>
const deviceStore = useDeviceStore()
const firmwareStore = useFirmwareStore()

// Track success state for Chirpy celebration
const showSuccessAnimation = ref(false)

// Watch for flash completion
watch(() => firmwareStore.$state.flashPercentDone, (newVal) => {
  if (newVal >= 100 && !firmwareStore.$state.isFlashing) {
    showSuccessAnimation.value = true
  }
})

watch(() => firmwareStore.$state.isFlashing, (isFlashing) => {
  if (isFlashing) {
    showSuccessAnimation.value = false
  }
})

const partition = computed(() => {
  if (firmwareStore.$state.flashingIndex === 0) {
    return t('flash.esp32.partition_app')
  }
  if (firmwareStore.$state.flashingIndex === 1) {
    return t('flash.esp32.partition_ota')
  }
  if (firmwareStore.$state.flashingIndex === 2) {
    return t('flash.esp32.partition_fs')
  }
  return ''
})

const showFlashButton = computed(() => {
  return !firmwareStore.$state.isFlashing && firmwareStore.$state.flashPercentDone < 1
})

const startOver = () => {
  firmwareStore.$state.isFlashing = false
  firmwareStore.$state.flashPercentDone = 0
}

const flash = async () => {
  const selectedTarget = deviceStore.$state.selectedTarget
  if (!selectedTarget) {
    console.error('No target selected')
    return
  }

  const cleanInstall = firmwareStore.$state.shouldCleanInstall
  if (cleanInstall && firmwareStore.hasFirmwareFile && !firmwareStore.isZipFile) {
    useToastStore().error(t('firmware.title'), t('firmware.instructions'))
    return
  }

  // Track this attempt before the picker so a cancellation is attributed correctly.
  // This is synchronous and leaves requestPort inside the click's activation window.
  firmwareStore.trackFlashStart(selectedTarget, { method: 'esptool', cleanInstall })

  // Ask for the serial port before manifest loading or firmware downloads.
  const serialPort = await firmwareStore.requestEspPort()
  if (!serialPort) return

  // Auto-detection can replace the selected board while the native picker is open.
  // Do not flash if the click's target no longer matches the current selection.
  if (deviceStore.$state.selectedTarget !== selectedTarget) {
    const error = new Error('Target selection changed while choosing the serial port.')
    error.name = 'TargetChangedError'
    firmwareStore.trackFlashError(error)
    useToastStore().warning(t('flash.title'), t('device.select_device'))
    return
  }

  firmwareStore.$state.partitionScheme = selectedTarget.partitionScheme
  if (cleanInstall) {
    await cleanInstallEsp32(serialPort, selectedTarget, true)
  }
  else {
    await updateEsp32(serialPort, selectedTarget, true)
  }
}
const canFullInstall = () => {
  // Assume bin file if it's not a zip file and prevent full install if its not a full factory bin
  if (firmwareStore.hasFirmwareFile && !firmwareStore.isZipFile && !firmwareStore.isFactoryBin)
    return false
  return true
}
const canBundleWebUI = ref(false)

const isNewFirmware = computed(() => {
  // Just check for *not* 2.5 firmware version for now
  return !firmwareStore.firmwareVersion.includes('2.5')
})

/** Which display builds this release published for the selected board. */
const variants = computed(() =>
  firmwareStore.targetVariants(deviceStore.$state.selectedTarget?.platformioTarget ?? ''),
)

const canInstallMui = computed(() => {
  if (!isNewFirmware.value)
    return false
  // Can't install MUI if we're installing the WebUI
  if (firmwareStore.shouldBundleWebUI)
    return false
  const hasMui = deviceStore.$state.selectedTarget?.hasMui === true
  // Still fetching the board list: hold the toggle back rather than show one
  // that is about to disappear.
  if (firmwareStore.releaseManifestPending)
    return false
  // Nothing to go on at all. Releases with no manifest get a probed board list
  // instead (see Flash.vue), so this is only reached before any board or
  // firmware is settled - keep the old behaviour there.
  if (variants.value.unknown)
    return hasMui
  // Otherwise only offer a choice this release can honour. Crowpanel and the
  // Wio Tracker L2 ship -tft alone, unphone and the Heltec V4 R8 OLED ship no
  // -tft at all; a toggle there just points at a build that 404s.
  return canChooseMui(variants.value, hasMui)
})

// With only one variant built there is nothing to choose, so pin the setting to
// it rather than leaving a stale value pointing at a build that was never
// published. pinnedMui returns undefined whenever the toggle is on screen, so
// this cannot fight the checkbox, and it holds off until the manifest resolves.
watchEffect(() => {
  const pinned = pinnedMui(variants.value, deviceStore.$state.selectedTarget?.hasMui === true)
  if (pinned !== undefined) firmwareStore.$state.shouldInstallMui = pinned
})

const canInstallInkHud = computed(() => {
  if (!isNewFirmware.value)
    return false
  return deviceStore.$state.selectedTarget.hasInkHud === true
})

watch(() => firmwareStore.$state.shouldInstallMui, () => {
  canBundleWebUI.value = !firmwareStore.$state.shouldInstallMui
})

watch(() => firmwareStore.$state.shouldCleanInstall, async () => {
  if (firmwareStore.isZipFile && firmwareStore.$state.selectedFile) {
    const entries = await listZipEntries(firmwareStore.$state.selectedFile)
    const foundWebUI = entries.find(filename => filename.startsWith('littlefswebui'))
    canBundleWebUI.value = !!foundWebUI
  }
  else if (firmwareStore.isPrBuild) {
    // CI artifacts never include the bundled WebUI filesystem
    canBundleWebUI.value = false
  }
  else if (firmwareStore.selectedFirmware) {
    canBundleWebUI.value = await checkIfRemoteFileExists(firmwareStore.getReleaseFileUrl(littleFsFileName.value)) && !firmwareStore.$state.shouldInstallMui
  }
  else {
    canBundleWebUI.value = false
  }
})

/**
 * The target board name with its variant suffix (without the version). Used to
 * look the target up in the release manifest and to load its mt.json. Resolved
 * in deviceStore so the flash gate in Flash.vue names the same board.
 */
const targetBoard = computed(() => deviceStore.selectedTargetBoard)

const targetPrefix = computed(() => `${targetBoard.value}-${firmwareStore.firmwareVersion}`)

const cleanInstallEsp32 = async (serialPort: SerialPort, selectedTarget: Esp32Target, flashStartTracked: boolean) => {
  // Coerce the partition scheme to be the same as the selected target for all 2.6.2+ firmwares
  if (selectedTarget.partitionScheme && twoPointSixPointTwoOrGreater.value) {
    firmwareStore.$state.partitionScheme = selectedTarget.partitionScheme
  }

  // Try to load the target-specific manifest for the selected variant
  if (firmwareStore.$state.releaseManifest && targetBoard.value) {
    await firmwareStore.loadTargetManifest(targetBoard.value)
  }

  // Use manifest-driven flashing if manifest is available
  if (firmwareStore.$state.manifest) {
    console.log('Using manifest-driven clean install')
    await firmwareStore.cleanInstallEspFlash(selectedTarget, serialPort, flashStartTracked)
  }
  else if (firmwareStore.isPrBuild) {
    // PR builds have no files on release.meshtastic.org for the legacy path
    firmwareStore.trackFlashError(new Error(t('firmware.pr.manifest_missing')))
    useToastStore().error(t('firmware.pr.flash_error_title'), t('firmware.pr.manifest_missing'))
  }
  else {
    // Legacy: use convention-based file naming
    const firmwareFile = firmwareStore.$state.hasManifest
      ? `firmware-${targetPrefix.value}.factory.bin`
      : `firmware-${targetPrefix.value}.bin`
    const otaFile = selectedTarget.architecture === 'esp32-s3' ? 'bleota-s3.bin' : 'bleota.bin'
    console.log('Using legacy clean install:', firmwareFile, otaFile, littleFsFileName.value)
    firmwareStore.cleanInstallEspFlashLegacy(firmwareFile, otaFile, littleFsFileName.value, selectedTarget, serialPort, flashStartTracked)
  }
}

const twoPointSixPointTwoOrGreater = computed(() => {
  if (!firmwareStore.firmwareVersion) {
    return false
  }
  if (firmwareStore.firmwareVersion.includes('2.6')
    && !firmwareStore.firmwareVersion.includes('2.6.0') // 2.6.1 is pre-partition scheme
    && !firmwareStore.firmwareVersion.includes('2.6.1')) { // 2.6.0 is pre-partition scheme
    return true
  }
})

const littleFsFileName = computed(() => {
  const prefix = firmwareStore.shouldBundleWebUI ? 'littlefswebui' : 'littlefs'
  const littleFsInfix = isNewFirmware.value ? `${targetPrefix.value}` : firmwareStore.firmwareVersion
  return `${prefix}-${littleFsInfix}.bin`
})

const updateEsp32 = async (serialPort: SerialPort, selectedTarget: Esp32Target, flashStartTracked: boolean) => {
  // Try to load the target-specific manifest for the selected variant
  if (firmwareStore.$state.releaseManifest && targetBoard.value) {
    await firmwareStore.loadTargetManifest(targetBoard.value)
  }

  // Use manifest-driven flashing if manifest is available
  if (firmwareStore.$state.manifest) {
    console.log('Using manifest-driven update flash')
    await firmwareStore.updateEspFlash(selectedTarget, serialPort, flashStartTracked)
  }
  else if (firmwareStore.isPrBuild) {
    // PR builds have no files on release.meshtastic.org for the legacy path
    firmwareStore.trackFlashError(new Error(t('firmware.pr.manifest_missing')))
    useToastStore().error(t('firmware.pr.flash_error_title'), t('firmware.pr.manifest_missing'))
  }
  else {
    // Legacy: use convention-based file naming
    const firmwareFile = firmwareStore.$state.hasManifest
      ? `firmware-${targetPrefix.value}.bin`
      : `firmware-${targetPrefix.value}-update.bin`
    console.log('Using legacy update flash:', firmwareFile)
    firmwareStore.updateEspFlashLegacy(firmwareFile, selectedTarget, serialPort, flashStartTracked)
  }
}
</script>

<style scoped>
.chirpy-flash-container {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 0.75rem;
  border-radius: 1rem;
  background: linear-gradient(145deg, rgba(103, 234, 148, 0.08), rgba(103, 234, 148, 0.02));
  border: 1px solid rgba(103, 234, 148, 0.2);
  animation: container-glow 2s ease-in-out infinite;
}

@keyframes container-glow {
  0%, 100% { 
    box-shadow: 0 0 20px rgba(103, 234, 148, 0.15);
  }
  50% { 
    box-shadow: 0 0 35px rgba(103, 234, 148, 0.25);
  }
}

.chirpy-dancing {
  width: 80px;
  height: 80px;
  object-fit: contain;
  border-radius: 1rem;
  border: 1px solid rgba(103, 234, 148, 0.3);
  padding: 0.5rem;
  background: rgba(103, 234, 148, 0.05);
}

.chirpy-success {
  filter: drop-shadow(0 0 15px rgba(103, 234, 148, 0.6));
}

.chirpy-status-text {
  margin-top: 0.75rem;
  font-size: 0.875rem;
  font-weight: 500;
  color: #67EA94;
  text-align: center;
  animation: text-pulse 1.5s ease-in-out infinite;
}

@keyframes text-pulse {
  0%, 100% { opacity: 0.8; }
  50% { opacity: 1; }
}
</style>

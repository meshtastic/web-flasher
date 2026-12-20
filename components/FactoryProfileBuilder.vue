<template>
  <button
    ref="triggerButton"
    type="button"
    class="btn-secondary"
    :class="{ 'ring-2 ring-meshtastic': profileStore.isActive }"
    @click="openPanel"
  >
    <SlidersHorizontal class="h-4 w-4 shrink-0" />
    <span
      v-if="profileStore.isActive"
      data-dd-privacy="hidden"
    >{{ $t('profile.active', { name: profileStore.profile?.name }) }}</span>
    <span v-else>{{ $t('profile.button') }}</span>
  </button>

  <Teleport to="body">
    <!-- Keys and passwords live in this form: keep it out of session replays -->
    <div
      v-if="open"
      data-dd-privacy="hidden"
      class="fixed inset-0 z-[65] modal-backdrop backdrop-blur-sm px-4 py-8 md:py-12"
      @click.self="close"
    >
      <div class="flex h-full w-full items-start justify-center">
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="profile-title"
          class="modal-content relative flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl text-theme shadow-2xl"
        >
          <div class="flex items-center justify-between border-b border-[var(--border-default)] p-4">
            <h3
              id="profile-title"
              class="flex items-center gap-2 text-lg font-semibold"
            >
              <SlidersHorizontal class="h-5 w-5 text-meshtastic" />
              {{ $t('profile.title') }}
            </h3>
            <button
              type="button"
              class="btn-icon"
              :aria-label="$t('actions.close_dialog')"
              @click="close"
            >
              <X class="h-4 w-4" />
            </button>
          </div>

          <div class="flex-1 space-y-3 overflow-y-auto p-4 text-sm">
            <p class="text-theme-muted">
              {{ $t('profile.intro') }}
            </p>
            <p class="text-warning">
              {{ $t('profile.secrets_note') }}
            </p>

            <label class="block">{{ $t('profile.name') }}
              <input
                ref="nameInput"
                v-model="form.name"
                :class="inputClass"
                maxlength="40"
                :placeholder="$t('profile.name_placeholder')"
              >
            </label>

            <!-- LoRa -->
            <details
              class="rounded-lg border border-theme p-3"
              open
            >
              <summary class="cursor-pointer font-semibold">
                {{ $t('profile.section_lora') }}
              </summary>
              <div class="mt-2 grid gap-2 sm:grid-cols-2">
                <label>{{ $t('profile.region') }}
                  <select
                    v-model="form.region"
                    :class="inputClass"
                  >
                    <option :value="null">{{ $t('profile.default') }}</option>
                    <option
                      v-for="o in regionOptions"
                      :key="o.value"
                      :value="o.value"
                    >{{ o.label }}</option>
                  </select>
                </label>
                <label>{{ $t('profile.modem_preset') }}
                  <select
                    v-model="form.modemPreset"
                    :class="inputClass"
                  >
                    <option :value="null">{{ $t('profile.default') }}</option>
                    <option
                      v-for="o in presetOptions"
                      :key="o.value"
                      :value="o.value"
                    >{{ o.label }}</option>
                  </select>
                </label>
                <label>{{ $t('profile.frequency_slot') }}
                  <input
                    v-model.number="numbers.channelNum"
                    type="number"
                    min="1"
                    :class="inputClass"
                    :placeholder="$t('profile.default')"
                  >
                </label>
                <label>{{ $t('profile.hop_limit') }}
                  <input
                    v-model.number="numbers.hopLimit"
                    type="number"
                    min="0"
                    max="7"
                    :class="inputClass"
                    :placeholder="$t('profile.default')"
                  >
                </label>
                <label>{{ $t('profile.tx_power') }}
                  <input
                    v-model.number="numbers.txPower"
                    type="number"
                    min="0"
                    max="30"
                    :class="inputClass"
                    :placeholder="$t('profile.default')"
                  >
                </label>
                <TriState
                  v-model="form.txEnabled"
                  :label="$t('profile.tx_enabled')"
                />
                <TriState
                  v-model="form.okToMqtt"
                  :label="$t('profile.ok_to_mqtt')"
                />
                <TriState
                  v-model="form.ignoreMqtt"
                  :label="$t('profile.ignore_mqtt')"
                />
              </div>
            </details>

            <!-- Event mode -->
            <details class="rounded-lg border border-theme p-3">
              <summary class="cursor-pointer font-semibold">
                {{ $t('profile.section_event') }}
              </summary>
              <p class="mt-1 text-theme-muted">
                {{ $t('profile.event_help') }}
              </p>
              <label class="mt-2 flex items-center gap-2">
                <input
                  v-model="form.eventMode"
                  type="checkbox"
                >
                {{ $t('profile.event_mode') }}
              </label>
              <div
                v-if="form.eventMode"
                class="mt-2 grid gap-2 sm:grid-cols-2"
              >
                <label>{{ $t('profile.event_edition') }}
                  <select
                    v-model="form.eventEdition"
                    :class="inputClass"
                  >
                    <option
                      :value="null"
                      disabled
                    >{{ $t('profile.event_edition_pick') }}</option>
                    <option
                      v-for="o in EVENT_EDITIONS"
                      :key="o.value"
                      :value="o.value"
                    >{{ o.label }}</option>
                  </select>
                </label>
                <label>{{ $t('profile.event_hop_limit') }}
                  <input
                    v-model.number="numbers.eventHopLimit"
                    type="number"
                    min="0"
                    max="7"
                    :class="inputClass"
                    :placeholder="$t('profile.default')"
                  >
                </label>
              </div>
            </details>

            <!-- Channels -->
            <details class="rounded-lg border border-theme p-3">
              <summary class="cursor-pointer font-semibold">
                {{ $t('profile.section_channels') }} ({{ form.channels.length }})
              </summary>
              <p class="mt-1 text-theme-muted">
                {{ $t('profile.channels_help') }}
              </p>
              <div
                v-for="(ch, i) in form.channels"
                :key="i"
                class="mt-2 grid gap-2 rounded-lg bg-surface-primary p-2 sm:grid-cols-[1fr,2fr,auto]"
              >
                <input
                  v-model="ch.name"
                  :class="inputClass"
                  maxlength="11"
                  :placeholder="i === 0 ? $t('profile.channel_primary') : $t('profile.channel_name')"
                >
                <div class="flex gap-1">
                  <input
                    v-model="ch.psk"
                    :class="inputClass"
                    class="font-mono"
                    :placeholder="$t('profile.channel_key')"
                  >
                  <button
                    type="button"
                    class="btn-icon mt-1"
                    :title="$t('profile.generate_key')"
                    @click="ch.psk = randomPsk()"
                  >
                    <RefreshCw class="h-4 w-4" />
                  </button>
                </div>
                <button
                  type="button"
                  class="btn-icon mt-1"
                  :aria-label="$t('profile.remove')"
                  @click="form.channels.splice(i, 1)"
                >
                  <Trash class="h-4 w-4" />
                </button>
                <div class="flex flex-wrap items-end gap-3 sm:col-span-3">
                  <label>{{ $t('profile.position_precision') }}
                    <input
                      :value="ch.positionPrecision ?? ''"
                      type="number"
                      min="0"
                      max="32"
                      :class="inputClass"
                      :placeholder="$t('profile.default')"
                      @input="ch.positionPrecision = numberOrNull($event)"
                    >
                  </label>
                  <label class="flex items-center gap-2 pb-2">
                    <input
                      v-model="ch.uplinkEnabled"
                      type="checkbox"
                    >
                    {{ $t('profile.uplink') }}
                  </label>
                  <label class="flex items-center gap-2 pb-2">
                    <input
                      v-model="ch.downlinkEnabled"
                      type="checkbox"
                    >
                    {{ $t('profile.downlink') }}
                  </label>
                </div>
              </div>
              <button
                v-if="form.channels.length < 8"
                type="button"
                class="btn-secondary mt-2"
                @click="addChannel"
              >
                <Plus class="h-4 w-4" /> {{ $t('profile.add_channel') }}
              </button>
            </details>

            <!-- Device and owner -->
            <details class="rounded-lg border border-theme p-3">
              <summary class="cursor-pointer font-semibold">
                {{ $t('profile.section_device') }}
              </summary>
              <div class="mt-2 grid gap-2 sm:grid-cols-2">
                <label>{{ $t('profile.role') }}
                  <select
                    v-model="form.role"
                    :class="inputClass"
                  >
                    <option :value="null">{{ $t('profile.default') }}</option>
                    <option
                      v-for="o in roleOptions"
                      :key="o.value"
                      :value="o.value"
                    >{{ o.label }}</option>
                  </select>
                </label>
                <label>{{ $t('profile.rebroadcast_mode') }}
                  <select
                    v-model="form.rebroadcastMode"
                    :class="inputClass"
                  >
                    <option :value="null">{{ $t('profile.default') }}</option>
                    <option
                      v-for="o in rebroadcastOptions"
                      :key="o.value"
                      :value="o.value"
                    >{{ o.label }}</option>
                  </select>
                </label>
                <label>{{ $t('profile.node_info_secs') }}
                  <input
                    v-model.number="numbers.nodeInfoBroadcastSecs"
                    type="number"
                    min="3600"
                    :class="inputClass"
                    :placeholder="$t('profile.default')"
                  >
                </label>
                <label>{{ $t('profile.timezone') }}
                  <input
                    v-model="form.tzdef"
                    :class="inputClass"
                    placeholder="EST5EDT,M3.2.0,M11.1.0"
                  >
                </label>
                <label>{{ $t('profile.long_name') }}
                  <input
                    v-model="form.longName"
                    :class="inputClass"
                    :placeholder="$t('profile.default')"
                  >
                </label>
                <label>{{ $t('profile.short_name') }}
                  <input
                    v-model="form.shortName"
                    :class="inputClass"
                    :placeholder="$t('profile.default')"
                  >
                </label>
              </div>
            </details>

            <!-- Security -->
            <details class="rounded-lg border border-theme p-3">
              <summary class="cursor-pointer font-semibold">
                {{ $t('profile.section_security') }}
              </summary>
              <p class="mt-1 text-theme-muted">
                {{ $t('profile.admin_keys_help') }}
              </p>
              <input
                v-for="i in 3"
                :key="i"
                v-model="form.adminKeys[i - 1]"
                :class="inputClass"
                class="font-mono"
                :placeholder="$t('profile.admin_key', { n: i })"
              >
              <label class="mt-2 flex items-center gap-2">
                <input
                  v-model="form.isManaged"
                  type="checkbox"
                >
                {{ $t('profile.managed') }}
              </label>
              <label class="mt-2 block">{{ $t('profile.bluetooth_pin') }}
                <input
                  v-model.number="numbers.bluetoothFixedPin"
                  type="number"
                  min="100000"
                  max="999999"
                  :class="inputClass"
                  :placeholder="$t('profile.default')"
                >
              </label>
            </details>

            <!-- Position -->
            <details class="rounded-lg border border-theme p-3">
              <summary class="cursor-pointer font-semibold">
                {{ $t('profile.section_position') }}
              </summary>
              <div class="mt-2 grid gap-2 sm:grid-cols-3">
                <label>{{ $t('profile.latitude') }}
                  <input
                    v-model.number="numbers.fixedLatitude"
                    type="number"
                    step="any"
                    :class="inputClass"
                  >
                </label>
                <label>{{ $t('profile.longitude') }}
                  <input
                    v-model.number="numbers.fixedLongitude"
                    type="number"
                    step="any"
                    :class="inputClass"
                  >
                </label>
                <label>{{ $t('profile.altitude') }}
                  <input
                    v-model.number="numbers.fixedAltitude"
                    type="number"
                    :class="inputClass"
                  >
                </label>
                <label>{{ $t('profile.gps_mode') }}
                  <select
                    v-model="form.gpsMode"
                    :class="inputClass"
                  >
                    <option :value="null">{{ $t('profile.default') }}</option>
                    <option
                      v-for="o in gpsModeOptions"
                      :key="o.value"
                      :value="o.value"
                    >{{ o.label }}</option>
                  </select>
                </label>
                <label>{{ $t('profile.position_secs') }}
                  <input
                    v-model.number="numbers.positionBroadcastSecs"
                    type="number"
                    min="0"
                    :class="inputClass"
                    :placeholder="$t('profile.default')"
                  >
                </label>
                <TriState
                  v-model="form.smartPosition"
                  :label="$t('profile.smart_position')"
                />
              </div>
            </details>

            <!-- Wi-Fi -->
            <details class="rounded-lg border border-theme p-3">
              <summary class="cursor-pointer font-semibold">
                {{ $t('profile.section_network') }}
              </summary>
              <div class="mt-2 grid gap-2 sm:grid-cols-2">
                <TriState
                  v-model="form.wifiEnabled"
                  :label="$t('profile.wifi_enabled')"
                />
                <label>{{ $t('profile.wifi_ssid') }}
                  <input
                    v-model="form.wifiSsid"
                    :class="inputClass"
                    :placeholder="$t('profile.default')"
                  >
                </label>
                <label>{{ $t('profile.wifi_psk') }}
                  <input
                    v-model="form.wifiPsk"
                    type="password"
                    autocomplete="off"
                    :class="inputClass"
                  >
                </label>
              </div>
            </details>

            <!-- MQTT -->
            <details class="rounded-lg border border-theme p-3">
              <summary class="cursor-pointer font-semibold">
                MQTT
              </summary>
              <div class="mt-2 grid gap-2 sm:grid-cols-2">
                <TriState
                  v-model="form.mqttEnabled"
                  :label="$t('profile.mqtt_enabled')"
                />
                <TriState
                  v-model="form.mqttEncryption"
                  :label="$t('profile.mqtt_encryption')"
                />
                <TriState
                  v-model="form.mqttTls"
                  :label="$t('profile.mqtt_tls')"
                />
                <label>{{ $t('profile.mqtt_address') }}
                  <input
                    v-model="form.mqttAddress"
                    :class="inputClass"
                    :placeholder="$t('profile.default')"
                  >
                </label>
                <label>{{ $t('profile.mqtt_root') }}
                  <input
                    v-model="form.mqttRoot"
                    :class="inputClass"
                    :placeholder="$t('profile.default')"
                  >
                </label>
                <label>{{ $t('profile.mqtt_username') }}
                  <input
                    v-model="form.mqttUsername"
                    :class="inputClass"
                  >
                </label>
                <label>{{ $t('profile.mqtt_password') }}
                  <input
                    v-model="form.mqttPassword"
                    type="password"
                    autocomplete="off"
                    :class="inputClass"
                  >
                </label>
              </div>
            </details>

            <!-- Boot screen and messages -->
            <details class="rounded-lg border border-theme p-3">
              <summary class="cursor-pointer font-semibold">
                {{ $t('profile.section_screen') }}
              </summary>
              <label class="mt-2 block">{{ $t('profile.splash_text') }}
                <input
                  v-model="form.splashText"
                  :class="inputClass"
                  maxlength="40"
                >
              </label>
              <label class="mt-2 block">{{ $t('profile.logo') }}
                <input
                  type="file"
                  accept="image/*"
                  class="mt-1 block w-full text-sm"
                  @change="onLogo"
                >
              </label>
              <div
                v-if="form.logo"
                class="mt-2 flex items-center gap-3"
              >
                <canvas
                  ref="logoPreview"
                  class="rounded border border-theme bg-black"
                  style="image-rendering: pixelated"
                />
                <button
                  type="button"
                  class="btn-secondary"
                  @click="invertLogo"
                >
                  {{ $t('profile.invert') }}
                </button>
                <button
                  type="button"
                  class="btn-secondary"
                  @click="form.logo = null"
                >
                  {{ $t('profile.remove') }}
                </button>
              </div>
              <label class="mt-2 block">{{ $t('profile.canned_messages') }}
                <input
                  v-model="form.cannedMessages"
                  :class="inputClass"
                  placeholder="Hi|Bye|Yes|No|Ok"
                >
              </label>
              <label class="mt-2 block">{{ $t('profile.ringtone') }}
                <input
                  v-model="form.ringtone"
                  :class="inputClass"
                  class="font-mono"
                  placeholder="24:d=32,o=5,b=565:f6,p,f6"
                >
              </label>
            </details>
          </div>

          <ul
            v-if="errors.length"
            role="alert"
            class="mx-4 my-2 max-h-32 overflow-y-auto list-disc space-y-1 rounded-lg border border-red-500/50 bg-red-500/10 p-3 pl-6 text-red-400"
          >
            <li
              v-for="e in errors"
              :key="e"
            >
              {{ e }}
            </li>
          </ul>
          <p
            v-else-if="payloadSize"
            class="px-4 pt-2 text-sm text-theme-muted"
          >
            {{ $t('profile.size', { size: payloadSize, max: PAYLOAD_MAX }) }}
          </p>
          <div class="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-default)] p-4">
            <div class="flex gap-2">
              <button
                type="button"
                class="btn-secondary"
                @click="loadFile"
              >
                <Upload class="h-4 w-4" /> {{ $t('profile.load') }}
              </button>
              <button
                type="button"
                class="btn-secondary"
                @click="saveFile"
              >
                <Download class="h-4 w-4" /> {{ $t('profile.save') }}
              </button>
            </div>
            <div class="flex gap-2">
              <button
                v-if="profileStore.isActive"
                type="button"
                class="btn-secondary"
                @click="clearProfile"
              >
                {{ $t('profile.clear') }}
              </button>
              <button
                type="button"
                class="btn-primary"
                :disabled="errors.length > 0"
                @click="useProfile"
              >
                {{ $t('profile.use') }}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<script lang="ts" setup>
import { computed, defineComponent, h, nextTick, reactive, ref, watch, type PropType } from 'vue'
import { onKeyStroke } from '@vueuse/core'
import { Download, Plus, RefreshCw, SlidersHorizontal, Trash, Upload, X } from 'lucide-vue-next'
import { Protobuf } from '@meshtastic/core'
import { saveAs } from 'file-saver'
import { useFactoryProfileStore } from '~/stores/factoryProfileStore'
import { encodeFactoryProfile } from '~/utils/factoryProfile/encode'
import {
  base64ToBytes, bytesToBase64, EVENT_EDITIONS, fitLogo, formToProfile, invertXbm, parseFormFile, randomPsk, rgbaToXbm, serializeForm,
} from '~/utils/factoryProfile/form'
import { presetAllowed, presetOffered, regionSupported } from '~/utils/factoryProfile/regions'
import { PAYLOAD_MAX } from '~/utils/factoryProfile/slot'
import { REFUSED_REBROADCAST_MODES, REFUSED_ROLES, validateFactoryProfile } from '~/utils/factoryProfile/validate'

const inputClass = 'mt-1 w-full px-3 py-2 text-sm rounded-lg bg-surface-primary border border-theme text-theme focus:outline-none focus:ring-2 focus:ring-meshtastic/60 focus:border-meshtastic'

// Yes / No / firmware default, for settings where "leave it alone" differs from "off".
const TriState = defineComponent({
  props: { modelValue: { type: Boolean as PropType<boolean | null>, default: null }, label: { type: String, required: true } },
  emits: ['update:modelValue'],
  setup(props, { emit }) {
    const { t } = useI18n()
    return () => h('label', {}, [props.label, h('select', {
      class: inputClass,
      value: props.modelValue === null ? '' : String(props.modelValue),
      onChange: (e: Event) => {
        const v = (e.target as HTMLSelectElement).value
        emit('update:modelValue', v === '' ? null : v === 'true')
      },
    }, [
      h('option', { value: '' }, t('profile.default')),
      h('option', { value: 'true' }, t('profile.on')),
      h('option', { value: 'false' }, t('profile.off')),
    ])])
  },
})

const profileStore = useFactoryProfileStore()
const open = ref(false)
const triggerButton = ref<HTMLButtonElement | null>(null)
const nameInput = ref<HTMLInputElement | null>(null)
// Kept in the store, so the draft survives this component unmounting (it does while the serial monitor is open)
const form = profileStore.form
const logoPreview = ref<HTMLCanvasElement | null>(null)

// v-model.number gives '' for a cleared input; map that back to "default".
const numericKeys = [
  'channelNum', 'hopLimit', 'txPower', 'nodeInfoBroadcastSecs', 'positionBroadcastSecs', 'bluetoothFixedPin',
  'fixedLatitude', 'fixedLongitude', 'fixedAltitude', 'eventHopLimit',
] as const
const numbers = reactive(Object.fromEntries(numericKeys.map(k => [k, form[k] ?? ''])) as Record<typeof numericKeys[number], number | ''>)
watch(numbers, () => {
  for (const k of numericKeys) form[k] = numbers[k] === '' || !Number.isFinite(numbers[k]) ? null : numbers[k] as number
})
const syncNumbers = () => {
  for (const k of numericKeys) numbers[k] = form[k] ?? ''
}
const numberOrNull = (e: Event) => {
  const v = (e.target as HTMLInputElement).valueAsNumber
  return Number.isFinite(v) ? v : null
}

function enumOptions(e: Record<string, string | number>, exclude: number[] = []) {
  return Object.entries(e)
    .filter(([, v]) => typeof v === 'number' && !exclude.includes(v as number))
    .map(([k, v]) => ({ value: v as number, label: k.replace(/_/g, ' ') }))
}
const Cfg = Protobuf.Config
const regionOptions = enumOptions(Cfg.Config_LoRaConfig_RegionCode as unknown as Record<string, number>).filter(o => regionSupported(o.value))
const allPresets = enumOptions(Cfg.Config_LoRaConfig_ModemPreset as unknown as Record<string, number>)
const presetOptions = computed(() => allPresets.filter(o => form.region === null ? presetOffered(o.value) : presetAllowed(form.region, o.value)))
// The firmware refuses router and retired roles in a profile; don't offer them
const roleOptions = enumOptions(Cfg.Config_DeviceConfig_Role as unknown as Record<string, number>, [...REFUSED_ROLES])
const rebroadcastOptions = enumOptions(Cfg.Config_DeviceConfig_RebroadcastMode as unknown as Record<string, number>, [...REFUSED_REBROADCAST_MODES])
const gpsModeOptions = enumOptions(Cfg.Config_PositionConfig_GpsMode as unknown as Record<string, number>)

const built = computed(() => {
  try {
    const profile = formToProfile(form)
    const errors = validateFactoryProfile(profile)
    const size = errors.length ? 0 : encodeFactoryProfile(profile).length
    if (size > PAYLOAD_MAX) errors.push(`Profile is ${size} bytes; the firmware holds ${PAYLOAD_MAX}.`)
    return { profile, errors, size }
  }
  catch (e) {
    return { profile: null, errors: [(e as Error).message], size: 0 }
  }
})
const loadError = ref('')
const errors = computed(() => loadError.value ? [loadError.value, ...built.value.errors] : built.value.errors)
// A failed load is about the file, not the form: drop it once the form changes
watch(form, () => {
  loadError.value = ''
}, { deep: true })
const payloadSize = computed(() => built.value.size)

function addChannel() {
  form.channels.push({ name: '', psk: form.channels.length === 0 ? 'AQ==' : randomPsk(), positionPrecision: null, uplinkEnabled: false, downlinkEnabled: false })
}

async function onLogo(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0]
  if (!file) return
  const bitmap = await createImageBitmap(file)
  const { width, height } = fitLogo(bitmap.width, bitmap.height)
  const canvas = new OffscreenCanvas(width, height)
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(bitmap, 0, 0, width, height)
  const { data } = ctx.getImageData(0, 0, width, height)
  form.logo = { width, height, xbm: bytesToBase64(rgbaToXbm(data, width, height)) }
}

// Works on the stored bits, so a logo loaded from a profile file can be inverted too
function invertLogo() {
  if (!form.logo) return
  const { width, height, xbm } = form.logo
  form.logo = { width, height, xbm: bytesToBase64(invertXbm(base64ToBytes(xbm, 'Boot logo'), width, height)) }
}

function drawPreview() {
  const canvas = logoPreview.value
  if (!canvas || !form.logo) return
  const { width, height } = form.logo
  const bits = base64ToBytes(form.logo.xbm, 'logo')
  const rowBytes = Math.ceil(width / 8)
  canvas.width = width
  canvas.height = height
  canvas.style.width = `${width * 2}px`
  const ctx = canvas.getContext('2d')!
  const img = ctx.createImageData(width, height)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const on = (bits[y * rowBytes + (x >> 3)]! >> (x & 7)) & 1
      img.data.set(on ? [255, 255, 255, 255] : [0, 0, 0, 255], (y * width + x) * 4)
    }
  }
  ctx.putImageData(img, 0, 0)
}
watch(() => form.logo, () => nextTick(drawPreview))

function useProfile() {
  if (!built.value.profile || errors.value.length) return
  profileStore.setProfile(built.value.profile)
  close()
}

function clearProfile() {
  profileStore.clear()
  syncNumbers()
  loadError.value = ''
}

function saveFile() {
  const name = form.name.trim() || 'profile'
  saveAs(new Blob([serializeForm(form)], { type: 'application/json' }), `${name.replace(/[^\w-]+/g, '-')}.meshprofile.json`)
}

function loadFile() {
  const input = document.createElement('input')
  input.type = 'file'
  input.accept = '.json,application/json'
  input.onchange = async () => {
    const file = input.files?.[0]
    if (!file) return
    try {
      Object.assign(form, parseFormFile(await file.text()))
      syncNumbers()
    }
    catch (e) {
      loadError.value = (e as Error).message
    }
  }
  input.click()
}

function openPanel() {
  open.value = true
  nextTick(() => nameInput.value?.focus())
}

function close() {
  open.value = false
  nextTick(() => triggerButton.value?.focus())
}

onKeyStroke('Escape', () => {
  if (open.value) close()
})
</script>

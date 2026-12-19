import { useState } from "react";
import { View, Pressable, StyleSheet, Text, Switch } from "react-native";
import { Copy } from "../../../i18n/en";
import { C } from "../../../theme/colors";
import { SettingsRow } from "./SettingsRow";

interface Props {
  copy: Copy;
  reminderHour?: number;
  onReminderHourChange?: (hour: number) => void;
  notificationsEnabled?: boolean;
  soundEnabled?: boolean;
  reduceMotion?: boolean;
  onNotificationToggle?: (enabled: boolean) => void;
  onSoundToggle?: (enabled: boolean) => void;
  onReduceMotionToggle?: (reduced: boolean) => void;
}

const trackColor = { false: C.primaryBorder, true: C.attentionStrong };

/** Reminder, sound and motion toggles as rows of the preferences group. */
export function SoundAndMotionCard({
  copy,
  reminderHour = 19, onReminderHourChange,
  notificationsEnabled = true,
  soundEnabled = true,
  reduceMotion = false,
  onNotificationToggle,
  onSoundToggle,
  onReduceMotionToggle,
}: Props) {
  const [selectingHour, setSelectingHour] = useState(false);
  return (
    <>
      <SettingsRow
        icon="notifications-outline"
        tint={C.attentionSoft}
        title={copy.profile.remindersTitle}
        right={
          <Switch
            value={notificationsEnabled}
            onValueChange={onNotificationToggle}
            trackColor={trackColor}
            thumbColor={C.surface}
            accessibilityLabel={copy.profile.remindersTitle}
          />
        }
      />
      {notificationsEnabled && <>
        <SettingsRow icon="time-outline" tint={C.attentionSoft}
          title={copy.profile.reminderTime + " · " + String(reminderHour).padStart(2, "0") + ":00"}
          onPress={() => setSelectingHour(open => !open)} />
        {selectingHour && <View style={S.hourGrid}>
          {Array.from({ length: 24 }, (_, hour) => (
            <Pressable key={hour} accessibilityRole="button" accessibilityState={{ selected: hour === reminderHour }}
              style={[S.hour, hour === reminderHour && S.hourSelected]}
              onPress={() => { onReminderHourChange?.(hour); setSelectingHour(false); }}>
              <Text style={S.hourText}>{String(hour).padStart(2, "0")}:00</Text>
            </Pressable>
          ))}
        </View>}
      </>}
      <SettingsRow
        icon="volume-medium-outline"
        tint={C.rewardSoft}
        title={copy.profile.soundEffectsTitle}
        right={
          <Switch
            value={soundEnabled}
            onValueChange={onSoundToggle}
            trackColor={trackColor}
            thumbColor={C.surface}
            accessibilityLabel={copy.profile.soundEffectsTitle}
          />
        }
      />
      <SettingsRow
        icon="pulse-outline"
        tint={C.successSoft}
        title={copy.profile.reduceMotionTitle}
        right={
          <Switch
            value={reduceMotion}
            onValueChange={onReduceMotionToggle}
            trackColor={trackColor}
            thumbColor={C.surface}
            accessibilityLabel={copy.profile.reduceMotionTitle}
          />
        }
      />
    </>
  );
}

const S = StyleSheet.create({
  hourGrid: { flexDirection: "row", flexWrap: "wrap" },
  hour: { padding: 12, backgroundColor: C.surface },
  hourSelected: { backgroundColor: C.attentionSoft },
  hourText: { color: C.ink },
});

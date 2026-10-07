import { t, getLanguage, getLocale } from "./i18n";
import React, { type ReactNode } from "react";
import {
  ActivityIndicator,
  Pressable,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
  type ViewStyle,
} from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { label } from "./types";

export const colors = {
  ink: "#242925",
  muted: "#737870",
  line: "#e4e5df",
  background: "#f6f5f2",
  white: "#ffffff",
  accent: "#bd4929",
  soft: "#f9ebe5",
  green: "#35714f",
  greenSoft: "#eaf2ec",
  red: "#b03e36",
  redSoft: "#faece9",
};
export type IconName = React.ComponentProps<typeof Ionicons>["name"];
export const Icon = ({
  name,
  color = colors.ink,
  size = 22,
}: {
  name: IconName;
  color?: string;
  size?: number;
}) => <Ionicons name={name} size={size} color={color} />;
export function Body({
  children,
  muted,
  style,
  numberOfLines,
}: {
  children: ReactNode;
  muted?: boolean;
  style?: any;
  numberOfLines?: number;
}) {
  return (
    <Text
      numberOfLines={numberOfLines}
      style={[s.body, muted && { color: colors.muted }, style]}
    >
      {children}
    </Text>
  );
}
export function Heading({
  children,
  large,
}: {
  children: ReactNode;
  large?: boolean;
}) {
  return (
    <Text accessibilityRole="header" style={large ? s.title : s.heading}>
      {children}
    </Text>
  );
}
export function Button({
  title,
  onPress,
  secondary,
  danger,
  disabled,
  busy,
  icon,
}: {
  title: string;
  onPress: () => void;
  secondary?: boolean;
  danger?: boolean;
  disabled?: boolean;
  busy?: boolean;
  icon?: IconName;
}) {
  const foreground = secondary
    ? danger
      ? colors.red
      : colors.ink
    : colors.white;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: !!disabled || !!busy }}
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed }) => [
        s.button,
        secondary && s.secondary,
        danger && !secondary && { backgroundColor: colors.red },
        (pressed || disabled || busy) && { opacity: 0.55 },
      ]}
    >
      {busy ? (
        <ActivityIndicator color={foreground} />
      ) : icon ? (
        <Icon name={icon} color={foreground} size={18} />
      ) : null}
      <Text style={[s.buttonText, { color: foreground }]}>{title}</Text>
    </Pressable>
  );
}
export function IconButton({
  icon,
  label: name,
  onPress,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={name}
      onPress={onPress}
      style={({ pressed }) => [
        s.iconButton,
        pressed && { backgroundColor: colors.line },
      ]}
    >
      <Icon name={icon} />
    </Pressable>
  );
}
export function Field({
  label: name,
  required = false,
  ...props
}: TextInputProps & { label: string; required?: boolean }) {
  return (
    <View style={s.field}>
      <View style={s.spread}>
        <Text style={s.label}>{name}</Text>
        <Text style={s.requirement}>
          {t(required ? "Required" : "Optional")}
        </Text>
      </View>
      <TextInput
        accessibilityLabel={name}
        accessibilityHint={t(required ? "Required" : "Optional")}
        placeholderTextColor="#989b94"
        {...props}
        style={[
          s.input,
          props.multiline && { minHeight: 108, textAlignVertical: "top" },
          props.style,
        ]}
      />
    </View>
  );
}
export function Choices({
  label: name,
  value,
  options,
  onChange,
  required = false,
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (s: string) => void;
  required?: boolean;
}) {
  return (
    <View style={s.field}>
      <View style={s.spread}>
        <Text style={s.label}>{name}</Text>
        <Text style={s.requirement}>
          {t(required ? "Required" : "Optional")}
        </Text>
      </View>
      <View style={s.wrap}>
        {options.map((o) => (
          <Pressable
            accessibilityRole="radio"
            accessibilityState={{ checked: value === o.value }}
            key={o.value}
            onPress={() => onChange(o.value)}
            style={[s.choice, value === o.value && s.choiceActive]}
          >
            <Text
              style={[
                s.choiceText,
                value === o.value && { color: colors.accent },
              ]}
            >
              {o.label}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}
export function Card({
  children,
  style,
}: {
  children: ReactNode;
  style?: ViewStyle;
}) {
  return <View style={[s.card, style]}>{children}</View>;
}
export function Section({
  title,
  action,
  onPress,
}: {
  title: string;
  action?: string;
  onPress?: () => void;
}) {
  return (
    <View style={s.section}>
      <Heading>{title}</Heading>
      {action && (
        <Pressable
          accessibilityRole="button"
          onPress={onPress}
          style={{ paddingVertical: 12, paddingLeft: 12 }}
        >
          <Text
            style={{ color: colors.accent, fontWeight: "600", fontSize: 13 }}
          >
            {action}
          </Text>
        </Pressable>
      )}
    </View>
  );
}
export function Tag({ value }: { value: string }) {
  const good = [
    "approved",
    "completed",
    "on_track",
    "on_site",
    "delivered",
    "closed",
  ].includes(value);
  const bad = ["critical", "rejected", "at_risk", "overdue"].includes(value);
  const active = ["urgent", "submitted", "new", "in_delivery"].includes(value);
  return (
    <View
      style={[
        s.tag,
        {
          backgroundColor: good
            ? colors.greenSoft
            : bad
              ? colors.redSoft
              : active
                ? colors.soft
                : "#f0f1ed",
        },
      ]}
    >
      <Text
        style={{
          color: good
            ? colors.green
            : bad
              ? colors.red
              : active
                ? colors.accent
                : colors.muted,
          fontSize: 11,
          fontWeight: "600",
        }}
      >
        {label(value)}
      </Text>
    </View>
  );
}
export function Row({
  title,
  detail,
  icon,
  right,
  onPress,
  last,
}: {
  title: string;
  detail?: string;
  icon?: IconName;
  right?: ReactNode;
  onPress?: () => void;
  last?: boolean;
}) {
  return (
    <Pressable
      disabled={!onPress}
      accessibilityRole={onPress ? "button" : undefined}
      onPress={onPress}
      style={({ pressed }) => [
        s.row,
        !last && s.rowLine,
        pressed && { opacity: 0.6 },
      ]}
    >
      {icon && (
        <View style={s.rowIcon}>
          <Icon name={icon} size={21} />
        </View>
      )}
      <View style={{ flex: 1, gap: 5 }}>
        <Text style={s.rowTitle}>{title}</Text>
        {detail ? (
          <Body muted style={{ fontSize: 12, lineHeight: 18 }}>
            {detail}
          </Body>
        ) : null}
      </View>
      {right}
      {onPress && (
        <Icon name="chevron-forward" size={16} color={colors.muted} />
      )}
    </Pressable>
  );
}
export function Empty({
  title,
  description,
}: {
  title: string;
  description?: string;
}) {
  return (
    <View style={s.empty}>
      <Icon name="layers-outline" color={colors.muted} size={30} />
      <Heading>{title}</Heading>
      {description && (
        <Body muted style={{ textAlign: "center" }}>
          {description}
        </Body>
      )}
    </View>
  );
}
export function Notice({
  children,
  error,
}: {
  children: ReactNode;
  error?: boolean;
}) {
  return (
    <View
      accessibilityRole={error ? "alert" : undefined}
      style={[s.notice, error && { backgroundColor: colors.redSoft }]}
    >
      <Icon
        name={error ? "alert-circle-outline" : "information-circle-outline"}
        color={error ? colors.red : colors.accent}
        size={19}
      />
      <Body
        style={{
          flex: 1,
          color: error ? colors.red : colors.ink,
          fontSize: 13,
        }}
      >
        {children}
      </Body>
    </View>
  );
}
export function Page({
  children,
  refreshing,
  onRefresh,
}: {
  children: ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={{ flex: 1 }}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
      contentInsetAdjustmentBehavior="never"
      contentContainerStyle={[s.page, { paddingBottom: Math.max(40, insets.bottom + 24) }]}
      refreshControl={
        onRefresh ? (
          <RefreshControl
            refreshing={!!refreshing}
            onRefresh={onRefresh}
            tintColor={colors.accent}
          />
        ) : undefined
      }
    >
      {children}
    </ScrollView>
  );
}
export function Progress({
  value,
  planned,
}: {
  value: number;
  planned?: number;
}) {
  return (
    <View style={{ gap: 8 }}>
      <View style={s.spread}>
        <Body muted style={{ fontSize: 12 }}>
          {planned !== undefined
            ? t("Completed · plan {percent}%", { percent: planned })
            : t("Completed")}
        </Body>
        <Body style={{ fontSize: 13, fontWeight: "700" }}>{value}%</Body>
      </View>
      <View style={s.track}>
        <View
          style={[s.fill, { width: `${Math.max(0, Math.min(value, 100))}%` }]}
        />
      </View>
    </View>
  );
}
export const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  page: {
    padding: 22,
    paddingBottom: 32,
    gap: 16,
    width: "100%",
    maxWidth: 780,
    alignSelf: "center",
  },
  body: { fontSize: 14, lineHeight: 21, color: colors.ink },
  title: {
    fontSize: 32,
    lineHeight: 39,
    fontWeight: "700",
    letterSpacing: -1,
    color: colors.ink,
  },
  heading: {
    fontSize: 18,
    lineHeight: 25,
    fontWeight: "600",
    letterSpacing: -0.4,
    color: colors.ink,
  },
  button: {
    minHeight: 49,
    paddingHorizontal: 17,
    paddingVertical: 13,
    backgroundColor: colors.accent,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 9,
  },
  secondary: {
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
  },
  buttonText: { fontSize: 14, fontWeight: "600", textAlign: "center" },
  iconButton: {
    width: 46,
    height: 46,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 23,
  },
  card: {
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: colors.line,
    gap: 14,
  },
  section: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 9,
  },
  field: { gap: 8 },
  requirement: { fontSize: 11, color: colors.muted },
  label: { fontSize: 13, fontWeight: "600", color: colors.ink, flexShrink: 1 },
  input: {
    minHeight: 50,
    borderWidth: 1,
    borderColor: "#d9dcd4",
    backgroundColor: colors.white,
    borderRadius: 11,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: colors.ink,
  },
  wrap: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  spread: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  horizontal: { flexDirection: "row", gap: 12, alignItems: "center" },
  choice: {
    paddingHorizontal: 14,
    minHeight: 44,
    paddingVertical: 12,
    borderRadius: 10,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
  },
  choiceActive: { backgroundColor: colors.soft, borderColor: "#dbac99" },
  choiceText: { fontSize: 13, fontWeight: "500", color: colors.muted },
  tag: {
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 6,
    alignSelf: "flex-start",
  },
  row: {
    flexDirection: "row",
    gap: 12,
    alignItems: "center",
    paddingVertical: 15,
  },
  rowLine: { borderBottomWidth: 1, borderBottomColor: colors.line },
  rowTitle: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: "600",
    color: colors.ink,
  },
  rowIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: colors.background,
    alignItems: "center",
    justifyContent: "center",
  },
  empty: {
    paddingVertical: 35,
    paddingHorizontal: 20,
    gap: 10,
    alignItems: "center",
  },
  notice: {
    padding: 14,
    borderRadius: 12,
    backgroundColor: colors.soft,
    flexDirection: "row",
    gap: 10,
    alignItems: "flex-start",
  },
  track: {
    height: 5,
    borderRadius: 4,
    backgroundColor: "#e9ebe5",
    overflow: "hidden",
  },
  fill: { height: 5, borderRadius: 4, backgroundColor: colors.green },
});

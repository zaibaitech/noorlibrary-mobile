import React from "react";
import { ScrollView, Text, View } from "react-native";
import { BackBar } from "../src/components/ui";
import { ReaderSettingsControls } from "../src/components/ReaderSettingsControls";
import { useSettings } from "../src/state/AppProviders";
import { GUTTER } from "../src/theme/layout";
import { type } from "../src/theme/type";
import { useAppTheme } from "../src/theme/useAppTheme";

export default function ReadingSettingsScreen() {
  const { t, isRTL, readerDefaults, setReaderDefaults } = useSettings();
  const theme = useAppTheme();
  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <BackBar title={t("readerDefaults")} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: GUTTER, paddingBottom: 40 }}>
        <Text style={[type.caption, { color: theme.muted, textAlign: isRTL ? "right" : "left" }]}>{t("readerDefaultsHelp")}</Text>
        <ReaderSettingsControls settings={readerDefaults} onChange={setReaderDefaults} palette={theme} />
      </ScrollView>
    </View>
  );
}

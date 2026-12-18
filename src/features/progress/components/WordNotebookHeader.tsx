import { Ionicons } from "@expo/vector-icons";
import { Pressable, Text, TextInput, View } from "react-native";
import { Copy } from "../../../i18n/en";
import { C } from "../../../theme/colors";
import { S } from "./WordNotebookModal.styles";

export function NotebookHeader({ copy, count, onClose }: { copy: Copy; count: number; onClose: () => void }) {
  return (
    <View style={S.header}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={copy.home.wordDetailClose}
        style={S.closeBtn}
        onPress={onClose}
      >
        <Ionicons name="close" size={22} color={C.ink} />
      </Pressable>
      <Text style={S.headerTitle}>
        {copy.progress.wordNotebookTitle}
      </Text>
      <View style={S.badgeCount}>
        <Text style={S.badgeCountTxt}>{count}</Text>
      </View>
    </View>
  );
}

export function NotebookSearchBox({ copy, query, onQuery }: {
  copy: Copy; query: string; onQuery: (query: string) => void;
}) {
  return (
    <View style={S.searchBox}>
      <Ionicons name="search" size={18} color={C.muted} />
      <TextInput
        style={S.searchInput}
        placeholder={
          copy.progress.searchWordPlaceholder
        }
        placeholderTextColor={C.muted}
        value={query}
        onChangeText={onQuery}
        autoCapitalize="none"
        clearButtonMode="while-editing"
      />
      {query.length > 0 && (
        <Pressable onPress={() => onQuery("")}>
          <Ionicons name="close-circle" size={16} color={C.muted} />
        </Pressable>
      )}
    </View>
  );
}

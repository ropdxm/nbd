import React, { useState, useEffect } from "react";
import { Image, Modal, View, ActivityIndicator } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { Client } from "./api";
import { Button, Body, Notice, s } from "./ui";
import { t } from "./i18n";

export function PhotoButton({
  client,
  photos,
}: {
  client: Client;
  photos: { uri: string; caption: string }[];
}) {
  const [index, setIndex] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [error, setError] = useState("");
  const [localUri, setLocalUri] = useState("");
  const photo = index === null ? null : photos[index];
  useEffect(() => {
    let active = true;
    let release: (() => void) | undefined;
    setLocalUri("");
    if (photo) {
      setLoading(true);
      setFailed(false);
      setError("");
      client
        .loadPhoto(photo.uri)
        .then((result) => {
          if (!active) {
            result.dispose();
            return;
          }
          release = result.dispose;
          setLocalUri(result.uri);
        })
        .catch((problem) => {
          if (active) {
            setFailed(true);
            setLoading(false);
            setError(problem.message);
          }
        });
    }
    return () => {
      active = false;
      release?.();
    };
  }, [photo?.uri, client]);
  if (!photos.length) return null;
  const select = (next: number) => {
    setLoading(true);
    setFailed(false);
    setIndex(next);
  };
  return (
    <>
      <Button
        secondary
        icon="image-outline"
        title={`${t("View photo")} (${photos.length})`}
        onPress={() => select(0)}
      />
      <Modal
        visible={!!photo}
        animationType="slide"
        onRequestClose={() => setIndex(null)}
      >
        <SafeAreaView style={[s.root, { padding: 20, gap: 12 }]}>
          <Button secondary title={t("Close")} onPress={() => setIndex(null)} />
          {photo && (
            <>
              <Body>{photo.caption}</Body>
              {loading && <ActivityIndicator />}
              {failed && (
                <Notice error>
                  {error || t("Could not load photo. Close and try again.")}
                </Notice>
              )}
              {!!localUri && (
                <Image
                  key={photo.uri}
                  source={{ uri: localUri }}
                  accessibilityLabel={photo.caption || t("Photo evidence")}
                  resizeMode="contain"
                  style={{ flex: 1, width: "100%" }}
                  onLoadEnd={() => setLoading(false)}
                  onError={() => setFailed(true)}
                />
              )}
              <View style={s.horizontal}>
                <Button
                  secondary
                  title={t("Previous")}
                  disabled={index === 0}
                  onPress={() => select(index! - 1)}
                />
                <Body>
                  {index! + 1} / {photos.length}
                </Body>
                <Button
                  secondary
                  title={t("Next")}
                  disabled={index === photos.length - 1}
                  onPress={() => select(index! + 1)}
                />
              </View>
            </>
          )}
        </SafeAreaView>
      </Modal>
    </>
  );
}

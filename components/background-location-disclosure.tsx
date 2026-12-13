import { Modal, StyleSheet, View } from 'react-native'

import Button from '@/components/ui/button'
import Text from '@/components/text'
import { COLORS } from '@/constants/theme'

type Props = {
  visible: boolean
  onAgree: () => void
  onNotNow: () => void
}

export default function BackgroundLocationDisclosure({
  visible,
  onAgree,
  onNotNow,
}: Props) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={() => undefined}
    >
      <View style={styles.backdrop}>
        <View accessibilityViewIsModal style={styles.dialog}>
          <Text size={22} lineHeight={28} weight={700} color="black">
            Background location use
          </Text>
          <Text size={16} lineHeight={24} color="grey-500">
            When Auto-update location is on, Livelens collects your precise
            location even when the app is closed or not in use. We send it to
            Livelens to update your profile location when you leave your saved
            area and show nearby service requests. You can turn this off anytime
            in Profile &gt; Auto-update location.
          </Text>
          <View style={styles.buttons}>
            <Button
              label="Agree and continue"
              onPress={onAgree}
              btnStyle={styles.button}
            />
            <Button
              label="Not now"
              onPress={onNotNow}
              buttonColor="grey-100"
              labelColor="grey-700"
              btnStyle={styles.button}
            />
          </View>
        </View>
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 24,
    backgroundColor: '#00000099',
  },
  dialog: {
    rowGap: 16,
    padding: 24,
    borderRadius: 16,
    backgroundColor: COLORS.white,
  },
  buttons: {
    rowGap: 10,
    marginTop: 8,
  },
  button: {
    minHeight: 48,
  },
})

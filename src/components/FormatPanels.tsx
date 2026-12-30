import { StyleSheet, Text } from 'react-native';
import { colors, font } from '../theme';
import { isLossless } from '../utils/convert';
import type { EncodeFormat } from '../utils/skia';
import { LabeledSlider } from './LabeledSlider';
import { Panel } from './Panel';
import { Segmented, type SegmentOption } from './Segmented';

const FORMATS: SegmentOption<EncodeFormat>[] = [
  { label: 'JPG', value: 'jpeg' },
  { label: 'PNG', value: 'png' },
  { label: 'WEBP', value: 'webp' },
  { label: 'BMP', value: 'bmp' },
];

type Props = {
  format: EncodeFormat;
  onFormat: (format: EncodeFormat) => void;
  quality: number;
  onQuality: (quality: number) => void;
};

/** What to convert to, for one photo or for several. */
export function FormatPanels({ format, onFormat, quality, onQuality }: Props) {
  const lossless = isLossless(format);
  return (
    <>
      <Panel title="Output format">
        <Segmented options={FORMATS} value={format} onChange={onFormat} />
        <Text style={styles.hint}>
          {format === 'bmp'
            ? 'BMP is uncompressed (large files) — great for lossless pipelines.'
            : lossless
              ? 'PNG is lossless — quality is fixed at maximum.'
              : 'JPG/WEBP are lossy — use the quality slider to trade size for detail.'}
        </Text>
      </Panel>

      {!lossless && (
        <Panel title="Quality">
          <LabeledSlider
            label="Compression quality"
            value={quality}
            min={10}
            max={100}
            step={1}
            format={(v) => `${Math.round(v)}%`}
            onChange={onQuality}
            resetTo={90}
          />
        </Panel>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  hint: { color: colors.textDim, fontSize: font.small, lineHeight: 18 },
});

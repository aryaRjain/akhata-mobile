import React, { useMemo, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  formatPickerHeaderDate,
  getDaysInMonth,
  getMonthLabel,
  getShortMonthLabel,
  getWeekdayIndex,
  parseCalendarDay,
  toCalendarDay,
} from '../ledgerMath';
import { LedgerColors, LedgerMetrics } from '../theme';
import type { CalendarDay } from '../types';

type SinglePickerTab = 'Date' | 'Month';

interface SingleDatePickerModalProps {
  visible: boolean;
  title?: string;
  initialDate: CalendarDay;
  onCancel: () => void;
  onApply: (date: CalendarDay) => void;
}

const WEEKDAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'] as const;

export function SingleDatePickerModal({
  visible,
  title = 'Select Date',
  initialDate,
  onCancel,
  onApply,
}: SingleDatePickerModalProps) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onCancel}
      statusBarTranslucent>
      {visible ? (
        <SingleDatePickerContent
          title={title}
          initialDate={initialDate}
          onCancel={onCancel}
          onApply={onApply}
        />
      ) : null}
    </Modal>
  );
}

function SingleDatePickerContent({
  title,
  initialDate,
  onCancel,
  onApply,
}: Omit<SingleDatePickerModalProps, 'visible'>) {
  const [activeTab, setActiveTab] = useState<SinglePickerTab>('Date');
  const [draftDate, setDraftDate] = useState<CalendarDay>(initialDate);
  const [viewYear, setViewYear] = useState<number>(() => parseCalendarDay(initialDate).year);
  const [viewMonth, setViewMonth] = useState<number>(() => parseCalendarDay(initialDate).month);

  const calendarCells = useMemo(() => {
    const firstWeekday = getWeekdayIndex(viewYear, viewMonth, 1);
    const totalDays = getDaysInMonth(viewYear, viewMonth);
    const cells: (number | null)[] = [];
    for (let i = 0; i < firstWeekday; i++) {
      cells.push(null);
    }
    for (let d = 1; d <= totalDays; d++) {
      cells.push(d);
    }
    while (cells.length % 7 !== 0) {
      cells.push(null);
    }
    return cells;
  }, [viewYear, viewMonth]);

  const shiftMonth = (delta: number) => {
    let m = viewMonth + delta;
    let y = viewYear;
    if (m < 1) {
      m = 12;
      y -= 1;
    } else if (m > 12) {
      m = 1;
      y += 1;
    }
    setViewMonth(m);
    setViewYear(y);
  };

  return (
    <View style={styles.backdrop}>
      <View style={styles.dialog}>
        <Text style={styles.summaryLabel}>{title}</Text>
        <Text style={styles.summaryDate}>{formatPickerHeaderDate(draftDate)}</Text>

        <View style={styles.tabRow}>
          {(['Date', 'Month'] as SinglePickerTab[]).map((tab) => {
            const active = activeTab === tab;
            return (
              <Pressable
                key={tab}
                onPress={() => setActiveTab(tab)}
                style={styles.tabButton}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}>
                <Text style={[styles.tabText, active && styles.tabTextActive]}>{tab}</Text>
                {active ? <View style={styles.tabUnderline} /> : null}
              </Pressable>
            );
          })}
        </View>

        <View style={styles.calendarCard}>
          {activeTab === 'Month' ? (
            <View>
              <View style={styles.monthHeader}>
                <Pressable onPress={() => setViewYear((y) => y - 1)} style={styles.arrowBtn}>
                  <Text style={styles.arrowText}>{'‹'}</Text>
                </Pressable>
                <Text style={styles.monthTitle}>{viewYear}</Text>
                <Pressable onPress={() => setViewYear((y) => y + 1)} style={styles.arrowBtn}>
                  <Text style={styles.arrowText}>{'›'}</Text>
                </Pressable>
              </View>
              <View style={styles.monthGrid}>
                {Array.from({ length: 12 }, (_, idx) => idx + 1).map((m) => {
                  const selected = m === viewMonth;
                  return (
                    <Pressable
                      key={m}
                      onPress={() => {
                        setViewMonth(m);
                        setActiveTab('Date');
                      }}
                      style={[styles.monthTile, selected && styles.monthTileSelected]}>
                      <Text
                        style={[
                          styles.monthTileText,
                          selected && styles.monthTileTextSelected,
                        ]}>
                        {getShortMonthLabel(m)}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ) : (
            <View>
              <View style={styles.monthHeader}>
                <Pressable onPress={() => shiftMonth(-1)} style={styles.arrowBtn}>
                  <Text style={styles.arrowText}>{'‹'}</Text>
                </Pressable>
                <Text style={styles.monthTitle}>{getMonthLabel(viewYear, viewMonth)}</Text>
                <Pressable onPress={() => shiftMonth(1)} style={styles.arrowBtn}>
                  <Text style={styles.arrowText}>{'›'}</Text>
                </Pressable>
              </View>

              <View style={styles.weekRow}>
                {WEEKDAY_LETTERS.map((wd, idx) => (
                  <Text key={idx} style={styles.weekdayLabel}>
                    {wd}
                  </Text>
                ))}
              </View>

              <View style={styles.daysGrid}>
                {calendarCells.map((day, idx) => {
                  if (day === null) {
                    return <View key={`empty-${idx}`} style={styles.dayCell} />;
                  }
                  const iso = toCalendarDay(viewYear, viewMonth, day);
                  const isSelected = iso === draftDate;
                  return (
                    <Pressable
                      key={iso}
                      onPress={() => setDraftDate(iso)}
                      style={styles.dayCell}>
                      <View style={[styles.dayCircle, isSelected && styles.dayCircleSelected]}>
                        <Text style={[styles.dayText, isSelected && styles.dayTextSelected]}>
                          {day}
                        </Text>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          )}
        </View>

        <View style={styles.actionsRow}>
          <Pressable
            onPress={onCancel}
            accessibilityRole="button"
            style={({ pressed }) => [styles.actionPill, styles.cancelPill, pressed && { opacity: 0.85 }]}>
            <Text style={styles.cancelText}>Cancel</Text>
          </Pressable>
          <Pressable
            onPress={() => onApply(draftDate)}
            accessibilityRole="button"
            style={({ pressed }) => [styles.actionPill, styles.applyPill, pressed && { opacity: 0.88 }]}>
            <Text style={styles.applyText}>Apply</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: LedgerColors.modalScrim,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 18,
  },
  dialog: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: LedgerColors.canvasSurface,
    borderRadius: LedgerMetrics.radiusDialog,
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 16,
  },
  summaryLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: LedgerColors.inkSecondary,
    marginBottom: 2,
  },
  summaryDate: {
    fontSize: 18,
    fontWeight: '700',
    color: LedgerColors.inkPrimary,
    marginBottom: 12,
  },
  tabRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: LedgerColors.dividerHairline,
    marginBottom: 12,
  },
  tabButton: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    position: 'relative',
  },
  tabText: {
    fontSize: 14,
    fontWeight: '500',
    color: LedgerColors.inkSecondary,
  },
  tabTextActive: {
    color: LedgerColors.inkPrimary,
    fontWeight: '700',
  },
  tabUnderline: {
    position: 'absolute',
    bottom: 0,
    height: 3,
    width: '55%',
    backgroundColor: LedgerColors.action,
    borderRadius: 2,
  },
  calendarCard: {
    backgroundColor: LedgerColors.action,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 14,
    marginBottom: 14,
  },
  monthHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  arrowBtn: {
    width: 38,
    height: 38,
    justifyContent: 'center',
    alignItems: 'center',
  },
  arrowText: {
    color: LedgerColors.onAction,
    fontSize: 26,
    fontWeight: '600',
    lineHeight: 28,
  },
  monthTitle: {
    color: LedgerColors.onAction,
    fontSize: 17,
    fontWeight: '700',
  },
  weekRow: {
    flexDirection: 'row',
    marginBottom: 6,
  },
  weekdayLabel: {
    flex: 1,
    textAlign: 'center',
    color: LedgerColors.onAction,
    fontSize: 13,
    fontWeight: '700',
  },
  daysGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCell: {
    width: '14.2857%',
    aspectRatio: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  dayCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  dayCircleSelected: {
    backgroundColor: LedgerColors.canvasSurface,
  },
  dayText: {
    color: LedgerColors.onAction,
    fontSize: 14,
    fontWeight: '500',
  },
  dayTextSelected: {
    color: LedgerColors.inkPrimary,
    fontWeight: '700',
  },
  monthGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingVertical: 6,
  },
  monthTile: {
    width: '31%',
    height: 44,
    borderRadius: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  monthTileSelected: {
    backgroundColor: LedgerColors.canvasSurface,
  },
  monthTileText: {
    color: LedgerColors.onAction,
    fontSize: 15,
    fontWeight: '600',
  },
  monthTileTextSelected: {
    color: LedgerColors.inkPrimary,
    fontWeight: '700',
  },
  actionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  actionPill: {
    flex: 1,
    height: LedgerMetrics.primaryControlHeight,
    borderRadius: LedgerMetrics.radiusPill,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cancelPill: {
    backgroundColor: LedgerColors.inputFill,
    borderWidth: 1,
    borderColor: LedgerColors.cardBorder,
  },
  applyPill: {
    backgroundColor: LedgerColors.action,
  },
  cancelText: {
    color: LedgerColors.inkPrimary,
    fontSize: 15,
    fontWeight: '600',
  },
  applyText: {
    color: LedgerColors.onAction,
    fontSize: 15,
    fontWeight: '700',
  },
});

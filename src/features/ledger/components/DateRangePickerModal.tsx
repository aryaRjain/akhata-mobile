import React, { useMemo, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  compareCalendarDays,
  formatPickerHeaderDate,
  getDaysInMonth,
  getMonthLabel,
  getShortMonthLabel,
  getWeekdayIndex,
  isValidDateRange,
  parseCalendarDay,
  toCalendarDay,
} from '../ledgerMath';
import { LedgerColors, LedgerMetrics } from '../theme';
import type { CalendarDay, DateRange } from '../types';

type PickerTab = 'From' | 'To' | 'Month';

interface DateRangePickerModalProps {
  visible: boolean;
  initialRange: DateRange;
  onCancel: () => void;
  onApply: (range: DateRange) => void;
}

const WEEKDAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'] as const;

export function DateRangePickerModal({
  visible,
  initialRange,
  onCancel,
  onApply,
}: DateRangePickerModalProps) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onCancel}
      statusBarTranslucent>
      {visible ? (
        <DateRangePickerContent
          initialRange={initialRange}
          onCancel={onCancel}
          onApply={onApply}
        />
      ) : null}
    </Modal>
  );
}

function DateRangePickerContent({
  initialRange,
  onCancel,
  onApply,
}: Omit<DateRangePickerModalProps, 'visible'>) {
  const [activeTab, setActiveTab] = useState<PickerTab>('From');
  const [draftFrom, setDraftFrom] = useState<CalendarDay>(initialRange.from);
  const [draftTo, setDraftTo] = useState<CalendarDay>(initialRange.to);
  const [viewYear, setViewYear] = useState<number>(() => parseCalendarDay(initialRange.from).year);
  const [viewMonth, setViewMonth] = useState<number>(() => parseCalendarDay(initialRange.from).month);

  const draftRange: DateRange = { from: draftFrom, to: draftTo };
  const rangeValid = isValidDateRange(draftRange);

  const selectedDay = activeTab === 'To' ? draftTo : draftFrom;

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

  const handleTabSwitch = (nextTab: PickerTab) => {
    setActiveTab(nextTab);
    if (nextTab === 'From') {
      const p = parseCalendarDay(draftFrom);
      setViewYear(p.year);
      setViewMonth(p.month);
    } else if (nextTab === 'To') {
      const p = parseCalendarDay(draftTo);
      setViewYear(p.year);
      setViewMonth(p.month);
    }
  };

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

  const handleSelectDay = (day: number) => {
    const picked = toCalendarDay(viewYear, viewMonth, day);
    if (activeTab === 'To') {
      setDraftTo(picked);
    } else {
      setDraftFrom(picked);
    }
  };

  const handlePickMonth = (monthIndex: number) => {
    setViewMonth(monthIndex);
    setActiveTab('From');
  };

  const handleNextOrApply = () => {
    if (activeTab === 'From') {
      handleTabSwitch('To');
      return;
    }
    if (activeTab === 'Month') {
      handleTabSwitch('From');
      return;
    }
    if (rangeValid) {
      onApply(draftRange);
    }
  };

  return (
      <View style={styles.backdrop}>
        <View style={styles.dialog}>
          {/* Top From / To Summary Header */}
          <View style={styles.summaryRow}>
            <Pressable
              style={styles.summaryCol}
              onPress={() => handleTabSwitch('From')}
              accessibilityRole="button">
              <Text style={styles.summaryLabel}>From</Text>
              <Text
                style={[
                  styles.summaryDate,
                  !rangeValid && styles.summaryDateError,
                ]}>
                {formatPickerHeaderDate(draftFrom)}
              </Text>
            </Pressable>
            <Pressable
              style={styles.summaryCol}
              onPress={() => handleTabSwitch('To')}
              accessibilityRole="button">
              <Text style={styles.summaryLabel}>To</Text>
              <Text
                style={[
                  styles.summaryDate,
                  !rangeValid && styles.summaryDateError,
                ]}>
                {formatPickerHeaderDate(draftTo)}
              </Text>
            </Pressable>
          </View>

          {/* Tabs: From | To | Month */}
          <View style={styles.tabRow}>
            {(['From', 'To', 'Month'] as PickerTab[]).map((tab) => {
              const active = activeTab === tab;
              return (
                <Pressable
                  key={tab}
                  onPress={() => handleTabSwitch(tab)}
                  style={styles.tabButton}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}>
                  <Text style={[styles.tabText, active && styles.tabTextActive]}>{tab}</Text>
                  {active ? <View style={styles.tabUnderline} /> : null}
                </Pressable>
              );
            })}
          </View>

          {/* Olive Calendar / Month Card */}
          <View style={styles.calendarCard}>
            {activeTab === 'Month' ? (
              <View>
                <View style={styles.monthHeader}>
                  <Pressable onPress={() => setViewYear((y) => y - 1)} style={styles.navArrow} hitSlop={8}>
                    <Text style={styles.navArrowText}>{'‹'}</Text>
                  </Pressable>
                  <Text style={styles.monthTitle}>{viewYear}</Text>
                  <Pressable onPress={() => setViewYear((y) => y + 1)} style={styles.navArrow} hitSlop={8}>
                    <Text style={styles.navArrowText}>{'›'}</Text>
                  </Pressable>
                </View>
                <View style={styles.monthGrid}>
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((m) => {
                    const isCurrent = m === viewMonth;
                    return (
                      <Pressable
                        key={m}
                        onPress={() => handlePickMonth(m)}
                        style={[styles.monthCell, isCurrent && styles.monthCellSelected]}>
                        <Text
                          style={[
                            styles.monthCellText,
                            isCurrent && styles.monthCellTextSelected,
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
                  <Pressable onPress={() => shiftMonth(-1)} style={styles.navArrow} hitSlop={8}>
                    <Text style={styles.navArrowText}>{'‹'}</Text>
                  </Pressable>
                  <Text style={styles.monthTitle}>{getMonthLabel(viewYear, viewMonth)}</Text>
                  <Pressable onPress={() => shiftMonth(1)} style={styles.navArrow} hitSlop={8}>
                    <Text style={styles.navArrowText}>{'›'}</Text>
                  </Pressable>
                </View>

                <View style={styles.weekRow}>
                  {WEEKDAY_LETTERS.map((letter, idx) => (
                    <View key={idx} style={styles.dayCell}>
                      <Text style={styles.weekLetter}>{letter}</Text>
                    </View>
                  ))}
                </View>

                {Array.from({ length: calendarCells.length / 7 }).map((_, rowIdx) => (
                  <View key={rowIdx} style={styles.weekRow}>
                    {calendarCells.slice(rowIdx * 7, rowIdx * 7 + 7).map((dayNum, colIdx) => {
                      if (dayNum === null) {
                        return <View key={colIdx} style={styles.dayCell} />;
                      }
                      const cellDate = toCalendarDay(viewYear, viewMonth, dayNum);
                      const isSelected = cellDate === selectedDay;
                      const isBetween =
                        rangeValid &&
                        compareCalendarDays(cellDate, draftFrom) >= 0 &&
                        compareCalendarDays(cellDate, draftTo) <= 0;

                      return (
                        <Pressable
                          key={colIdx}
                          onPress={() => handleSelectDay(dayNum)}
                          style={[
                            styles.dayCell,
                            isBetween && !isSelected && styles.dayCellInRange,
                            isSelected && styles.dayCellSelected,
                          ]}>
                          <Text
                            style={[
                              styles.dayText,
                              isSelected && styles.dayTextSelected,
                            ]}>
                            {dayNum}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                ))}
              </View>
            )}
          </View>

          {!rangeValid ? (
            <Text style={styles.validationText}>
              From date cannot be later than To date.
            </Text>
          ) : null}

          {/* Bottom Actions: Cancel | Next / Apply */}
          <View style={styles.footerRow}>
            <Pressable onPress={onCancel} style={styles.footerBtn} accessibilityRole="button">
              <Text style={styles.footerBtnText}>Cancel</Text>
            </Pressable>

            {activeTab !== 'To' ? (
              <Pressable onPress={handleNextOrApply} style={styles.footerBtn} accessibilityRole="button">
                <Text style={styles.footerBtnText}>Next</Text>
              </Pressable>
            ) : null}

            <Pressable
              onPress={() => rangeValid && onApply(draftRange)}
              disabled={!rangeValid}
              style={[
                styles.applyPill,
                !rangeValid && styles.applyPillDisabled,
              ]}
              accessibilityRole="button">
              <Text
                style={[
                  styles.applyPillText,
                  !rangeValid && styles.applyPillTextDisabled,
                ]}>
                Apply
              </Text>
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
    padding: 16,
  },
  dialog: {
    width: '100%',
    maxWidth: 368,
    backgroundColor: LedgerColors.canvasSurface,
    borderRadius: LedgerMetrics.radiusDialog,
    paddingTop: 14,
    paddingBottom: 14,
    paddingHorizontal: 14,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: 10,
  },
  summaryCol: {
    alignItems: 'center',
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  summaryLabel: {
    fontSize: 12,
    color: LedgerColors.inkSecondary,
    marginBottom: 2,
  },
  summaryDate: {
    fontSize: 14,
    fontWeight: '500',
    color: LedgerColors.inkPrimary,
  },
  summaryDateError: {
    color: LedgerColors.error,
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
    fontSize: 15,
    fontWeight: '500',
    color: LedgerColors.inkSecondary,
  },
  tabTextActive: {
    color: LedgerColors.inkPrimary,
    fontWeight: '600',
  },
  tabUnderline: {
    position: 'absolute',
    bottom: 0,
    left: 10,
    right: 10,
    height: 3,
    backgroundColor: LedgerColors.selection,
    borderRadius: 2,
  },
  calendarCard: {
    backgroundColor: LedgerColors.strongSurface,
    borderRadius: 8,
    paddingVertical: 12,
    paddingHorizontal: 8,
  },
  monthHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    marginBottom: 12,
  },
  navArrow: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navArrowText: {
    fontSize: 26,
    color: LedgerColors.onStrong,
    fontWeight: '500',
    lineHeight: 28,
  },
  monthTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: LedgerColors.onStrong,
  },
  weekRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  dayCell: {
    flex: 1,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
  },
  dayCellInRange: {
    backgroundColor: LedgerColors.calendarRange,
  },
  dayCellSelected: {
    backgroundColor: LedgerColors.selection,
    borderRadius: 10,
  },
  weekLetter: {
    fontSize: 12,
    fontWeight: '600',
    color: LedgerColors.onStrong,
    opacity: 0.9,
  },
  dayText: {
    fontSize: 14,
    color: LedgerColors.onStrong,
    fontWeight: '500',
  },
  dayTextSelected: {
    color: LedgerColors.inkPrimary,
    fontWeight: '700',
  },
  monthGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    paddingHorizontal: 6,
    gap: 8,
  },
  monthCell: {
    width: '30%',
    height: 44,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: LedgerColors.calendarRange,
  },
  monthCellSelected: {
    backgroundColor: LedgerColors.selection,
  },
  monthCellText: {
    fontSize: 14,
    fontWeight: '600',
    color: LedgerColors.onStrong,
  },
  monthCellTextSelected: {
    color: LedgerColors.inkPrimary,
  },
  validationText: {
    marginTop: 8,
    fontSize: 13,
    color: LedgerColors.error,
    textAlign: 'center',
    fontWeight: '500',
  },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 10,
    marginTop: 14,
    paddingHorizontal: 4,
  },
  footerBtn: {
    paddingHorizontal: 14,
    height: 38,
    justifyContent: 'center',
    alignItems: 'center',
  },
  footerBtnText: {
    fontSize: 14,
    fontWeight: '600',
    color: LedgerColors.inkPrimary,
  },
  applyPill: {
    backgroundColor: LedgerColors.action,
    borderRadius: 20,
    paddingHorizontal: 18,
    height: 38,
    justifyContent: 'center',
    alignItems: 'center',
  },
  applyPillDisabled: {
    backgroundColor: LedgerColors.dividerHairline,
  },
  applyPillText: {
    fontSize: 14,
    fontWeight: '600',
    color: LedgerColors.onAction,
  },
  applyPillTextDisabled: {
    color: LedgerColors.inkPrimary,
  },
});

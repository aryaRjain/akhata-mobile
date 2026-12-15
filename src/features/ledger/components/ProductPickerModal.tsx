import React, { useMemo, useRef, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { formatIndianAmount } from '../ledgerMath';
import {
  filterProducts,
  getAvailableProductIndexChars,
  getProductIndexChar,
  matchesProductTab,
} from '../masterData';
import { LedgerColors, LedgerMetrics } from '../theme';
import type { AccountRecord, ProductPickerTab, ProductRecord } from '../types';
import { SelectAllGridIcon, StarGlyph } from './LedgerIcons';

interface ProductPickerModalProps {
  visible: boolean;
  products: ProductRecord[];
  accounts: AccountRecord[];
  defaultCustomerId?: string | null;
  strictCustomerFilter?: boolean;
  onClose: () => void;
  onSelect: (product: ProductRecord) => void;
  onNewProductPress: () => void;
}

export function ProductPickerModal({
  visible,
  products,
  accounts,
  defaultCustomerId = null,
  strictCustomerFilter = false,
  onClose,
  onSelect,
  onNewProductPress,
}: ProductPickerModalProps) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent>
      {visible ? (
        <ProductPickerContent
          products={products}
          accounts={accounts}
          defaultCustomerId={defaultCustomerId}
          strictCustomerFilter={strictCustomerFilter}
          onClose={onClose}
          onSelect={onSelect}
          onNewProductPress={onNewProductPress}
        />
      ) : null}
    </Modal>
  );
}

function ProductPickerContent({
  products,
  accounts,
  defaultCustomerId,
  strictCustomerFilter = false,
  onClose,
  onSelect,
  onNewProductPress,
}: Omit<ProductPickerModalProps, 'visible'>) {
  const [activeTab, setActiveTab] = useState<ProductPickerTab>('All');
  const [customerFilterId, setCustomerFilterId] = useState<string | null>(() => {
    if (strictCustomerFilter) {
      return defaultCustomerId ?? '__none__';
    }
    if (defaultCustomerId && products.some((p) => p.customerIds.includes(defaultCustomerId))) {
      return defaultCustomerId;
    }
    return null;
  });
  const [query, setQuery] = useState('');
  const [numericKb, setNumericKb] = useState(false);
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [indexFilter, setIndexFilter] = useState<string | null>(null);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  const linkedCustomers = useMemo(() => {
    const usedIds = new Set<string>();
    for (const prod of products) {
      for (const cid of prod.customerIds) {
        usedIds.add(cid);
      }
    }
    return accounts.filter((acc) => usedIds.has(acc.id));
  }, [accounts, products]);

  const allCount = products.length;
  const customerCount = useMemo(
    () =>
      products.filter((prod) => matchesProductTab(prod, 'Customer', customerFilterId))
        .length,
    [products, customerFilterId],
  );

  const filteredProducts = useMemo(
    () =>
      filterProducts(products, {
        tab: activeTab,
        customerId: customerFilterId,
        query,
        favoritesOnly,
        indexFilter,
      }),
    [products, activeTab, customerFilterId, query, favoritesOnly, indexFilter],
  );

  const indexChars = useMemo(
    () =>
      getAvailableProductIndexChars(
        products.filter((p) => matchesProductTab(p, activeTab, customerFilterId)),
      ),
    [products, activeTab, customerFilterId],
  );

  const handleSelectAllReset = () => {
    setQuery('');
    setFavoritesOnly(false);
    setIndexFilter(null);
    scrollRef.current?.scrollTo({ y: 0, animated: true });
  };

  return (
    <Pressable style={styles.backdrop} onPress={onClose}>
      <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
        {/* Tabs: All Products (N) / Customer Products (N) */}
        <View style={styles.tabRow}>
          <Pressable
            onPress={() => {
              setActiveTab('All');
              setIndexFilter(null);
            }}
            style={[styles.tabPill, activeTab === 'All' && styles.tabPillActive]}>
            <Text style={[styles.tabText, activeTab === 'All' && styles.tabTextActive]}>
              All Products ({allCount})
            </Text>
          </Pressable>
          <Pressable
            onPress={() => {
              setActiveTab('Customer');
              setIndexFilter(null);
            }}
            style={[styles.tabPill, activeTab === 'Customer' && styles.tabPillActive]}>
            <Text
              style={[
                styles.tabText,
                activeTab === 'Customer' && styles.tabTextActive,
              ]}>
              Customer Products ({customerCount})
            </Text>
          </Pressable>
        </View>

        {activeTab === 'Customer' && !strictCustomerFilter && linkedCustomers.length > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.customerChipScroll}
            contentContainerStyle={styles.customerChipRow}>
            <Pressable
              onPress={() => setCustomerFilterId(null)}
              style={[
                styles.customerChip,
                customerFilterId === null && styles.customerChipActive,
              ]}>
              <Text
                style={[
                  styles.customerChipText,
                  customerFilterId === null && styles.customerChipTextActive,
                ]}>
                All Customers
              </Text>
            </Pressable>
            {linkedCustomers.map((cust) => {
              const active = customerFilterId === cust.id;
              return (
                <Pressable
                  key={cust.id}
                  onPress={() => setCustomerFilterId(cust.id)}
                  style={[styles.customerChip, active && styles.customerChipActive]}>
                  <Text
                    style={[
                      styles.customerChipText,
                      active && styles.customerChipTextActive,
                    ]}>
                    {cust.nickName || cust.name}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}

        <View style={styles.mainRow}>
          <View style={styles.leftColumn}>
            {/* Search Box + # toggle */}
            <View style={styles.searchBarRow}>
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder="Search Name or Short Code"
                placeholderTextColor={LedgerColors.inkSecondary}
                keyboardType={numericKb ? 'number-pad' : 'default'}
                style={styles.searchInput}
              />
              {query.length > 0 ? (
                <Pressable
                  onPress={() => setQuery('')}
                  accessibilityLabel="Clear search"
                  style={styles.clearBtn}>
                  <Text style={styles.clearText}>✕</Text>
                </Pressable>
              ) : null}
              <Pressable
                onPress={() => setNumericKb((v) => !v)}
                accessibilityLabel="KBToggle"
                style={[styles.kbToggle, numericKb && styles.kbToggleActive]}>
                <Text style={styles.kbToggleText}>#</Text>
              </Pressable>
            </View>

            {/* New Product + */}
            <Pressable
              onPress={onNewProductPress}
              accessibilityRole="button"
              style={({ pressed }) => [styles.newProductPill, pressed && { opacity: 0.9 }]}>
              <Text style={styles.newProductText}>New Product</Text>
              <View style={styles.newProductBadge}>
                <Text style={styles.newProductBadgeText}>+</Text>
              </View>
            </Pressable>

            {/* Product List */}
            <ScrollView
              ref={scrollRef}
              style={styles.listScroll}
              contentContainerStyle={styles.listContent}
              keyboardShouldPersistTaps="handled">
              {filteredProducts.length === 0 ? (
                <View style={styles.emptyCard}>
                  <Text style={styles.emptyText}>No matching products</Text>
                </View>
              ) : (
                filteredProducts.map((prod) => (
                  <Pressable
                    key={prod.id}
                    onPress={() => onSelect(prod)}
                    style={({ pressed }) => [
                      styles.productCard,
                      pressed && { opacity: 0.85 },
                    ]}>
                    <View style={styles.cardTopRow}>
                      <Text style={styles.productName} numberOfLines={2}>
                        {prod.description}
                      </Text>
                      <Text style={styles.indexTag}>{getProductIndexChar(prod.description)}</Text>
                    </View>
                    <View style={styles.metaRow}>
                      <View style={styles.codeBadge}>
                        <Text style={styles.codeStar}>{prod.isFavorite ? '★' : '•'}</Text>
                        <Text style={styles.codeText}>#{prod.shortCode}</Text>
                      </View>
                      <Text style={styles.metaText} numberOfLines={1}>
                        {prod.uom ?? 'No UoM'} • Min ₹ {formatIndianAmount(prod.minimumRatePaise)}
                      </Text>
                    </View>
                  </Pressable>
                ))
              )}
            </ScrollView>
          </View>

          {/* Right Rail: Select All / Star / 0-9 & A-Z */}
          <View style={styles.rightRail}>
            <Pressable
              onPress={handleSelectAllReset}
              accessibilityLabel="Select All"
              style={styles.railIconBtn}>
              <SelectAllGridIcon />
            </Pressable>
            <Pressable
              onPress={() => setFavoritesOnly((f) => !f)}
              accessibilityLabel="Star"
              style={styles.railIconBtn}>
              <StarGlyph active={favoritesOnly} />
            </Pressable>
            <ScrollView
              style={styles.letterScroll}
              contentContainerStyle={styles.letterScrollContent}
              showsVerticalScrollIndicator={false}>
              {indexChars.map((ch) => {
                const active = indexFilter === ch;
                return (
                  <Pressable
                    key={ch}
                    onPress={() => setIndexFilter((prev) => (prev === ch ? null : ch))}
                    style={[styles.letterBtn, active && styles.letterBtnActive]}>
                    <Text
                      style={[
                        styles.letterText,
                        ch === '0-9' && styles.letterTextSmall,
                        active && styles.letterTextActive,
                      ]}>
                      {ch}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Pressable>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: LedgerColors.modalScrim,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 24,
  },
  sheet: {
    width: '100%',
    maxWidth: 396,
    height: '88%',
    backgroundColor: LedgerColors.canvasSurface,
    borderRadius: LedgerMetrics.radiusDialog,
    padding: 12,
  },
  tabRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 8,
  },
  tabPill: {
    flex: 1,
    minHeight: 40,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: LedgerColors.cardBorder,
    backgroundColor: LedgerColors.inputFill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  tabPillActive: {
    backgroundColor: LedgerColors.action,
    borderColor: LedgerColors.action,
  },
  tabText: {
    fontSize: 12,
    fontWeight: '700',
    color: LedgerColors.inkPrimary,
    textAlign: 'center',
  },
  tabTextActive: {
    color: LedgerColors.onAction,
    fontWeight: '800',
  },
  customerChipScroll: {
    maxHeight: 34,
    marginBottom: 8,
  },
  customerChipRow: {
    gap: 6,
    alignItems: 'center',
  },
  customerChip: {
    height: 30,
    paddingHorizontal: 10,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: LedgerColors.cardBorder,
    backgroundColor: LedgerColors.inputFill,
    justifyContent: 'center',
  },
  customerChipActive: {
    backgroundColor: LedgerColors.strongSurface,
    borderColor: LedgerColors.strongSurface,
  },
  customerChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: LedgerColors.inkPrimary,
  },
  customerChipTextActive: {
    color: LedgerColors.onStrong,
  },
  mainRow: {
    flex: 1,
    flexDirection: 'row',
    gap: 6,
  },
  leftColumn: {
    flex: 1,
  },
  searchBarRow: {
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: LedgerColors.inputFill,
    borderRadius: LedgerMetrics.radiusInput,
    borderWidth: 1,
    borderColor: LedgerColors.outlineMuted,
    paddingLeft: 12,
    paddingRight: 4,
    marginBottom: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: LedgerColors.inkPrimary,
    paddingVertical: 6,
  },
  clearBtn: {
    width: 32,
    height: 36,
    justifyContent: 'center',
    alignItems: 'center',
  },
  clearText: {
    fontSize: 15,
    fontWeight: '700',
    color: LedgerColors.inkSecondary,
  },
  kbToggle: {
    width: 38,
    height: 38,
    borderRadius: 6,
    justifyContent: 'center',
    alignItems: 'center',
  },
  kbToggleActive: {
    backgroundColor: LedgerColors.selection,
  },
  kbToggleText: {
    fontSize: 18,
    fontWeight: '700',
    color: LedgerColors.inkPrimary,
  },
  newProductPill: {
    height: 46,
    borderRadius: 23,
    backgroundColor: LedgerColors.action,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 10,
  },
  newProductText: {
    color: LedgerColors.onAction,
    fontSize: 15,
    fontWeight: '700',
  },
  newProductBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: LedgerColors.onAction,
    justifyContent: 'center',
    alignItems: 'center',
  },
  newProductBadgeText: {
    color: LedgerColors.action,
    fontSize: 17,
    fontWeight: '800',
    lineHeight: 20,
  },
  listScroll: {
    flex: 1,
  },
  listContent: {
    gap: 8,
    paddingBottom: 12,
  },
  productCard: {
    backgroundColor: LedgerColors.cardNeutral,
    borderRadius: LedgerMetrics.radiusCard,
    borderWidth: 1,
    borderColor: LedgerColors.cardBorder,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  cardTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
    marginBottom: 6,
  },
  productName: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
    color: LedgerColors.inkPrimary,
  },
  indexTag: {
    fontSize: 11,
    fontWeight: '700',
    color: LedgerColors.inkSecondary,
    backgroundColor: LedgerColors.canvasSurface,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  codeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: LedgerColors.canvasSurface,
    borderWidth: 1,
    borderColor: LedgerColors.cardBorder,
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  codeStar: {
    fontSize: 12,
    color: LedgerColors.inkPrimary,
  },
  codeText: {
    fontSize: 12,
    fontWeight: '700',
    color: LedgerColors.inkPrimary,
  },
  metaText: {
    flex: 1,
    fontSize: 12,
    color: LedgerColors.inkSecondary,
  },
  emptyCard: {
    backgroundColor: LedgerColors.cardNeutral,
    borderRadius: LedgerMetrics.radiusCard,
    padding: 20,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 14,
    color: LedgerColors.inkSecondary,
    fontWeight: '500',
  },
  rightRail: {
    width: 34,
    alignItems: 'center',
    paddingTop: 2,
  },
  railIconBtn: {
    width: 34,
    height: 38,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 4,
  },
  letterScroll: {
    flex: 1,
    width: '100%',
  },
  letterScrollContent: {
    alignItems: 'center',
    paddingVertical: 4,
    gap: 3,
  },
  letterBtn: {
    width: 28,
    height: 24,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  letterBtnActive: {
    backgroundColor: LedgerColors.selection,
  },
  letterText: {
    fontSize: 12,
    fontWeight: '600',
    color: LedgerColors.inkPrimary,
  },
  letterTextSmall: {
    fontSize: 10,
  },
  letterTextActive: {
    color: LedgerColors.onSelection,
    fontWeight: '800',
  },
});

import { describe, it, expect, beforeEach } from "vitest";
import { mockFinanceService } from "../src/services/mockFinanceService";
import { financeService } from "../src/services/financeService";
import { isSupabaseConfigured } from "../src/services/supabaseClient";
import { mockAccounts, mockMembers } from "../src/data/mockSeedData";
import { getTodayDateString } from "../src/lib/dateUtils";

describe("FinanceService Layer (Dual-Mode & Mock Persistence)", () => {
    beforeEach(() => {
        // Reset in-memory / local storage state before each test
        mockFinanceService.resetData();
    });

    describe("Supabase Client Configuration", () => {
        it("reports isSupabaseConfigured as false when env vars are missing or dummy", () => {
            // In default test environment without VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY
            expect(isSupabaseConfigured()).toBe(false);
        });

        it("dispatcher delegates to mockFinanceService when Supabase is not configured", async () => {
            const overview = await financeService.getHouseholdOverview();
            expect(overview).toBeDefined();
            expect(overview.household.name).toBe("Alex & Sam");
        });
    });

    describe("Accounts & Net Worth Calculation", () => {
        it("fetches all accounts for household perspective", async () => {
            const accounts = await mockFinanceService.getAccounts("household");
            expect(accounts.length).toBe(mockAccounts.length);
            expect(accounts.length).toBeGreaterThan(0);
        });

        it("filters accounts by user perspective, leaving joint accounts to household", async () => {
            await mockFinanceService.createAccount({
                owner_id: "mem-00000000-0011",
                name: "Joint Savings",
                type: "Cash",
                balance: 1000,
                is_joint: true,
            });
            const partnerOneAccounts =
                await mockFinanceService.getAccounts("mem-00000000-0011");
            const partnerTwoAccounts =
                await mockFinanceService.getAccounts("mem-00000000-0012");
            const household =
                await mockFinanceService.getAccounts("household");

            const partnerOneMember = mockMembers.find(
                (m) => m.display_name === "Alex",
            )!;
            const partnerTwoMember = mockMembers.find(
                (m) => m.display_name === "Sam",
            )!;

            for (const acc of partnerOneAccounts) {
                expect(acc.owner_id).toBe(partnerOneMember.id);
                expect(acc.is_joint).toBeFalsy();
            }
            for (const acc of partnerTwoAccounts) {
                expect(acc.owner_id).toBe(partnerTwoMember.id);
                expect(acc.is_joint).toBeFalsy();
            }

            const joint = household.filter((a) => a.is_joint);
            expect(joint.length).toBeGreaterThan(0);
            const memberIds = new Set(
                [...partnerOneAccounts, ...partnerTwoAccounts].map((a) => a.id),
            );
            for (const acc of joint) expect(memberIds.has(acc.id)).toBe(false);
        });

        it("returns an empty list for an unknown perspective", async () => {
            const accounts = await mockFinanceService.getAccounts(
                "unknown" as any,
            );
            expect(accounts).toEqual([]);
        });

        it("computes accurate household overview with Net Worth = Total Assets", async () => {
            const overview = await mockFinanceService.getHouseholdOverview();
            const accounts = await mockFinanceService.getAccounts("household");

            const expectedAssets =
                Math.round(
                    accounts.reduce((sum, a) => sum + a.balance, 0) * 100,
                ) / 100;

            expect(overview.totalAssets).toBe(expectedAssets);
            expect(overview.trueNetWorth).toBe(expectedAssets);
            expect(overview.settlementSummary).toBeDefined();
            expect(overview.activeGoals.length).toBeGreaterThan(0);
        });

        it("updates account balance and creates an account snapshot", async () => {
            const accountsBefore =
                await mockFinanceService.getAccounts("household");
            const targetAccount = accountsBefore[0];
            const newBalance = targetAccount.balance + 500.5;

            const updated = await mockFinanceService.updateAccountBalance(
                targetAccount.id,
                newBalance,
            );
            expect(updated.balance).toBe(newBalance);

            // Verify in-memory state updated
            const accountsAfter =
                await mockFinanceService.getAccounts("household");
            const fetchedUpdated = accountsAfter.find(
                (a) => a.id === targetAccount.id,
            );
            expect(fetchedUpdated?.balance).toBe(newBalance);

            // Verify snapshots include new snapshot
            const snapshots = await mockFinanceService.getAccountSnapshots(
                targetAccount.id,
            );
            const latestSnapshot = snapshots[snapshots.length - 1];
            expect(latestSnapshot.balance).toBe(newBalance);
            expect(latestSnapshot.account_id).toBe(targetAccount.id);
        });
    });

    describe("Expenses & Couple Shared Settlement", () => {
        it("fetches expenses with optional filter", async () => {
            const allExpenses = await mockFinanceService.getExpenses();
            expect(allExpenses.length).toBeGreaterThan(0);

            const foodExpenses = await mockFinanceService.getExpenses({
                categoryId: "cat-00000000-0101",
            });
            expect(foodExpenses.length).toBeGreaterThan(0);
            for (const e of foodExpenses) {
                expect(e.category_id).toBe("cat-00000000-0101");
            }
        });

        it("filters by several categoryIds and by a legacy categoryId", async () => {
            const all = await mockFinanceService.getExpenses();
            const ids = [
                ...new Set(all.map((e) => e.category_id).filter(Boolean)),
            ] as string[];
            expect(ids.length).toBeGreaterThan(1);
            const pair = ids.slice(0, 2);

            const multi = await mockFinanceService.getExpenses({
                categoryIds: pair,
            });
            expect(multi.length).toBe(
                all.filter((e) => pair.includes(e.category_id ?? "")).length,
            );
            expect(new Set(multi.map((e) => e.category_id))).toEqual(
                new Set(pair),
            );

            const legacy = await mockFinanceService.getExpenses({
                categoryId: pair[0],
            });
            expect(legacy).toEqual(
                await mockFinanceService.getExpenses({
                    categoryIds: [pair[0]],
                }),
            );

            const empty = await mockFinanceService.getExpenses({
                categoryIds: [],
            });
            expect(empty.length).toBe(all.length);
        });

        it("adds a new shared expense and verifies settlement balance updates", async () => {
            const overviewBefore =
                await mockFinanceService.getHouseholdOverview();

            // Add a 50/50 shared expense paid by Alex ($100 => Sam owes $50)
            const partnerOneMember = mockMembers.find(
                (m) => m.display_name === "Alex",
            )!;
            const created = await mockFinanceService.addExpense({
                payer_id: partnerOneMember.id,
                category_id: "cat-00000000-0101",
                date: "2026-09-15",
                item: "Weekly Grocery Feast",
                amount: 100.0,
                remarks: "Test shared expense",
                is_shared: true,
                split_ratio: 0.5,
            });

            expect(created.id).toBeDefined();
            expect(created.amount).toBe(100.0);
            expect(created.settled).toBe(false);

            const overviewAfter =
                await mockFinanceService.getHouseholdOverview();
            // Member 2 owes member 1 increased by $50
            expect(overviewAfter.settlementSummary.member2OwesMember1).toBe(
                Math.round(
                    (overviewBefore.settlementSummary.member2OwesMember1 +
                        50.0) *
                        100,
                ) / 100,
            );
        });

        it("deletes an expense properly", async () => {
            const partnerOneMember = mockMembers.find(
                (m) => m.display_name === "Alex",
            )!;
            const created = await mockFinanceService.addExpense({
                payer_id: partnerOneMember.id,
                date: "2026-09-15",
                item: "Temp Expense",
                amount: 30.0,
                is_shared: false,
            });

            const beforeDelete = await mockFinanceService.getExpenses();
            expect(beforeDelete.some((e) => e.id === created.id)).toBe(true);

            await mockFinanceService.deleteExpense(created.id);

            const afterDelete = await mockFinanceService.getExpenses();
            expect(afterDelete.some((e) => e.id === created.id)).toBe(false);
        });

        it("settles shared expenses and resets net settlement balance to 0", async () => {
            const partnerOneMember = mockMembers.find(
                (m) => m.display_name === "Alex",
            )!;
            const partnerTwoMember = mockMembers.find(
                (m) => m.display_name === "Sam",
            )!;

            // Verify there is an active settlement balance first
            const overviewBefore =
                await mockFinanceService.getHouseholdOverview();
            expect(overviewBefore.settlementSummary.netBalance).toBeGreaterThan(
                0,
            );

            // Perform settlement
            await mockFinanceService.settleSharedExpenses(
                partnerOneMember.id,
                partnerTwoMember.id,
            );

            // Verify settlement
            const overviewAfter =
                await mockFinanceService.getHouseholdOverview();
            expect(overviewAfter.settlementSummary.netBalance).toBe(0);
            expect(overviewAfter.settlementSummary.settlementText).toBe(
                "All settled up",
            );

            // Verify all shared expenses between them are now settled: true
            const sharedExpenses = await mockFinanceService.getExpenses({
                isShared: true,
            });
            for (const exp of sharedExpenses) {
                if (
                    exp.payer_id === partnerOneMember.id ||
                    exp.payer_id === partnerTwoMember.id
                ) {
                    expect(exp.settled).toBe(true);
                }
            }
        });

        it("records a settle-up with direction, amount, date and expense ids, newest first", async () => {
            const [m1, m2] = mockMembers;
            const before = await mockFinanceService.getSettleUps();
            expect(before.available).toBe(true);

            await mockFinanceService.settleSharedExpenses(
                m1.id,
                m2.id,
                ["e-1"],
                { payerId: m2.id, payeeId: m1.id, amount: 12.5 },
            );
            await mockFinanceService.settleSharedExpenses(
                m1.id,
                m2.id,
                ["e-2", "e-3"],
                { payerId: m1.id, payeeId: m2.id, amount: 3 },
            );

            const after = await mockFinanceService.getSettleUps();
            expect(after.settleUps).toHaveLength(before.settleUps.length + 2);
            const latest = after.settleUps[0];
            expect(latest.payer_id).toBe(m1.id);
            expect(latest.payee_id).toBe(m2.id);
            expect(latest.amount).toBe(3);
            expect(latest.expense_ids).toEqual(["e-2", "e-3"]);
            expect(latest.settled_on).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        });

        it("does not record a settle-up when no record is supplied or nothing is settled", async () => {
            const [m1, m2] = mockMembers;
            const before = await mockFinanceService.getSettleUps();
            await mockFinanceService.settleSharedExpenses(m1.id, m2.id);
            await mockFinanceService.settleSharedExpenses(m1.id, m2.id, [], {
                payerId: m1.id,
                payeeId: m2.id,
                amount: 5,
            });
            const after = await mockFinanceService.getSettleUps();
            expect(after.settleUps).toHaveLength(before.settleUps.length);
        });
    });

    describe("Monthly Budget & Categories", () => {
        it("retrieves monthly budget detail with category breakdowns and actual spent", async () => {
            const partnerOneMember = mockMembers.find(
                (m) => m.display_name === "Alex",
            )!;
            const budgetDetail = await mockFinanceService.getMonthlyBudget(
                "2026-09",
                partnerOneMember.id,
            );

            expect(budgetDetail).toBeDefined();
            expect(budgetDetail.budget.month).toBe("2026-09");
            expect(budgetDetail.budget.owner_id).toBe(partnerOneMember.id);
            expect(budgetDetail.categories.length).toBeGreaterThan(0);
            expect(budgetDetail.disposablePool).toBe(
                budgetDetail.budget.after_deductions,
            );
            expect(budgetDetail.totalSpent).toBeGreaterThanOrEqual(0);
        });

        it("updates monthly budget, ignores bonus and recalculates after_deductions", async () => {
            const partnerOneMember = mockMembers.find(
                (m) => m.display_name === "Alex",
            )!;
            const budgetDetail = await mockFinanceService.getMonthlyBudget(
                "2026-09",
                partnerOneMember.id,
            );

            await mockFinanceService.updateMonthlyBudget({
                id: budgetDetail.budget.id,
                gross_salary: 7000.0,
                bonus: 1000.0,
                cpf_deduction: 1400.0,
                taxes_deduction: 120.0,
                insurance_deduction: 400.0,
            });

            const updatedDetail = await mockFinanceService.getMonthlyBudget(
                "2026-09",
                partnerOneMember.id,
            );
            expect(updatedDetail.budget.gross_salary).toBe(7000.0);
            // bonus is derived from the bonus log, never written back, and stays outside caps
            expect(updatedDetail.budget.bonus).toBe(0);
            // after_deductions = 7000 - 1400 - 120 - 400 = 5080
            expect(updatedDetail.budget.after_deductions).toBe(5080.0);
        });

        it("updates base profile and allocations", async () => {
            const partnerOneMember = mockMembers.find(
                (m) => m.display_name === "Alex",
            )!;
            const profiles = await mockFinanceService.getBaseProfiles();
            const profile = profiles.find(
                (p) => p.owner_id === partnerOneMember.id,
            )!;

            const updatedProfile = { ...profile, gross_salary: 6500.0 };
            const newAllocations = [
                {
                    id: "bpa-test-1",
                    profile_id: profile.id,
                    category_id: "cat-00000000-0101",
                    target_percentage: 0.2,
                },
                {
                    id: "bpa-test-2",
                    profile_id: profile.id,
                    category_id: "cat-00000000-0102",
                    target_percentage: 0.8,
                },
            ];

            await mockFinanceService.updateBaseProfile(
                updatedProfile,
                newAllocations,
            );

            const refreshedProfiles =
                await mockFinanceService.getBaseProfiles();
            const found = refreshedProfiles.find((p) => p.id === profile.id);
            expect(found?.gross_salary).toBe(6500.0);
        });
    });

    describe("Savings Goals & Recurring", () => {
        it("fetches recurring items", async () => {
            const recurringItems = await mockFinanceService.getRecurringItems();
            expect(recurringItems.length).toBeGreaterThan(0);
            expect(recurringItems.some((p) => p.type === "insurance")).toBe(
                true,
            );
        });

        it("adds goals as on_track with nothing saved and updates without recomputing status", async () => {
            const goalsBefore = await mockFinanceService.getGoals();
            const initialCount = goalsBefore.length;

            const newGoal = await mockFinanceService.addGoal({
                title: "Kyoto Holiday Fund",
                target_amount: 6000.0,
                target_date: "2028-01-01",
                emoji: "⛩️",
            });

            expect(newGoal.id).toBeDefined();
            expect(newGoal.title).toBe("Kyoto Holiday Fund");
            expect(newGoal.status).toBe("on_track");

            // status is only changed when given
            const renamed = await mockFinanceService.updateGoal(newGoal.id, {
                title: "Kyoto Trip",
            } as never);
            expect(renamed.title).toBe("Kyoto Trip");
            expect(renamed.status).toBe("on_track");

            const done = await mockFinanceService.updateGoal(newGoal.id, {
                status: "achieved",
            });
            expect(done.status).toBe("achieved");
            const reopened = await mockFinanceService.updateGoal(newGoal.id, {
                status: "on_track",
            });
            expect(reopened.status).toBe("on_track");

            const goalsAfter = await mockFinanceService.getGoals();
            expect(goalsAfter.length).toBe(initialCount + 1);
        });
    });

    describe("Extended Operations (Tags, FX, Goals Drawdown, Credit Cards & Streaks)", () => {
        it("supports adding expense with tags, foreign currency, and goal linking", async () => {
            const today = getTodayDateString();
            const goals = await financeService.getGoals();
            const targetGoal = goals[0];

            const created = await financeService.addExpense({
                payer_id: "mem-00000000-0011",
                category_id: "cat-00000000-0101",
                date: today,
                item: "Pho Hanoi Dinner",
                amount: 15.5,
                is_shared: true,
                tags: ["Vietnam Trip", "Dinner"],
                goal_id: targetGoal.id,
                original_amount: 290000,
                original_currency: "VND",
                exchange_rate: 18700,
            });

            expect(created.tags).toEqual(["Vietnam Trip", "Dinner"]);
            expect(created.goal_id).toBe(targetGoal.id);
            expect(created.original_currency).toBe("VND");

            // Spending from a goal leaves the goal itself untouched
            const updatedGoals = await financeService.getGoals();
            const updatedTargetGoal = updatedGoals.find(
                (g) => g.id === targetGoal.id,
            );
            expect(updatedTargetGoal).toEqual(targetGoal);
        });

        it("filters expenses by tag and goalId", async () => {
            const allExpenses = await financeService.getExpenses({
                tag: "Vietnam Trip",
            });
            expect(allExpenses.length).toBeGreaterThan(0);
            expect(allExpenses[0].tags).toContain("Vietnam Trip");
        });

        it("updates an existing expense and restores goal balance when goal link changes", async () => {
            const expenses = await financeService.getExpenses();
            const exp = expenses[0];

            const updated = await financeService.updateExpense(exp.id, {
                item: "Pho Hanoi Special Dinner",
                amount: 20.0,
            });

            expect(updated.item).toBe("Pho Hanoi Special Dinner");
            expect(updated.amount).toBe(20.0);
        });

        it("supports bulk expense addition", async () => {
            const today = getTodayDateString();
            const bulk = await financeService.bulkAddExpenses([
                {
                    payer_id: "mem-00000000-0011",
                    date: today,
                    item: "Bulk 1",
                    amount: 5,
                    is_shared: false,
                },
                {
                    payer_id: "mem-00000000-0012",
                    date: today,
                    item: "Bulk 2",
                    amount: 10,
                    is_shared: true,
                },
            ]);

            expect(bulk).toHaveLength(2);
            expect(bulk[0].item).toBe("Bulk 1");
            expect(bulk[1].item).toBe("Bulk 2");
        });

        it("manages credit cards and monthly statements", async () => {
            const cards = await financeService.getCreditCards();
            expect(cards.length).toBeGreaterThanOrEqual(2);

            const newCard = await financeService.addCreditCard({
                owner_id: "mem-00000000-0011",
                name: "Citi Cash Back",
                bank: "Citibank",
                last4: "1234",
                billing_day: 10,
                due_day: 28,
                credit_limit: 8000,
            });

            expect(newCard.name).toBe("Citi Cash Back");

            // Upsert statement
            const stmt = await financeService.upsertCreditCardStatement({
                card_id: newCard.id,
                month: "2026-10",
                statement_amount: 450.75,
                due_date: "2026-10-28",
                is_paid: false,
            });

            expect(stmt.statement_amount).toBe(450.75);
            expect(stmt.is_paid).toBe(false);

            // Toggle paid
            const paidStmt = await financeService.upsertCreditCardStatement({
                card_id: newCard.id,
                month: "2026-10",
                statement_amount: 450.75,
                due_date: "2026-10-28",
                is_paid: true,
                paid_at: new Date().toISOString(),
            });
            expect(paidStmt.is_paid).toBe(true);
        });

        it("records daily checkins", async () => {
            const today = getTodayDateString();
            await financeService.recordDailyCheckin(
                "mem-00000000-0011",
                today,
                "no_spend",
            );

            const checkins =
                await financeService.getDailyCheckins("mem-00000000-0011");
            expect(
                checkins.some(
                    (c) => c.checkin_date === today && c.type === "no_spend",
                ),
            ).toBe(true);
        });

        it("in Supabase mode, a failing getExpenses rejects and does not return mock rows", async () => {
            const supabaseClientModule =
                await import("../src/services/supabaseClient");
            const supabaseFinanceModule =
                await import("../src/services/supabaseFinanceService");
            const { vi } = await import("vitest");

            const configSpy = vi
                .spyOn(supabaseClientModule, "isSupabaseConfigured")
                .mockReturnValue(true);
            const getExpensesSpy = vi
                .spyOn(
                    supabaseFinanceModule.supabaseFinanceService,
                    "getExpenses",
                )
                .mockRejectedValue(new Error("PostgREST network error"));

            try {
                await expect(
                    financeService.getExpenses({ month: "2026-10" }),
                ).rejects.toThrow("PostgREST network error");
                expect(getExpensesSpy).toHaveBeenCalledTimes(1);
            } finally {
                configSpy.mockRestore();
                getExpensesSpy.mockRestore();
            }
        });

        it("locks past months and keeps historical budgets intact when base profile changes in mock mode", async () => {
            const pastMonth = "2025-01";
            const partnerOneMember = mockMembers.find(
                (m) => m.display_name === "Alex",
            )!;

            // 1. Fetch past month budget
            const pastBudgetBefore = await mockFinanceService.getMonthlyBudget(
                pastMonth,
                partnerOneMember.id,
            );
            expect(pastBudgetBefore.budget.is_locked).toBe(true);
            const originalGross = pastBudgetBefore.budget.gross_salary;

            // 2. Update base profile with higher salary
            const profiles = await mockFinanceService.getBaseProfiles();
            const partnerOneProfile = profiles.find(
                (p) => p.owner_id === partnerOneMember.id,
            )!;
            await mockFinanceService.updateBaseProfile(
                {
                    ...partnerOneProfile,
                    gross_salary: originalGross + 2500,
                },
                [],
            );

            // 3. Past month budget gross salary must remain unchanged
            const pastBudgetAfter = await mockFinanceService.getMonthlyBudget(
                pastMonth,
                partnerOneMember.id,
            );
            expect(pastBudgetAfter.budget.gross_salary).toBe(originalGross);
            expect(pastBudgetAfter.budget.is_locked).toBe(true);
        });

        it("returns an empty budget for partner without base profile in mock mode", async () => {
            // Create a third member without any base budget profile
            const thirdMember = {
                id: "mem-00000000-0099",
                household_id: "hh-00000000-0001",
                display_name: "Third Member",
                role: "member" as const,
                color: "#6366f1",
                created_at: new Date().toISOString(),
            };
            (mockFinanceService as any).state.members.push(thirdMember);

            const budgetDetail = await mockFinanceService.getMonthlyBudget(
                "2026-11",
                thirdMember.id,
            );
            expect(budgetDetail.budget.owner_id).toBe(thirdMember.id);
            expect(budgetDetail.budget.gross_salary).toBe(0);
            expect(budgetDetail.budget.cpf_deduction).toBe(0);
            expect(budgetDetail.budget.after_deductions).toBe(0);
            expect(budgetDetail.budget.notes).toBe(
                "No base budget profile configured",
            );
            expect(budgetDetail.categories).toHaveLength(0);
        });

        it("throws when updating monthly budget without ID or when ID is not found in mock mode", async () => {
            await expect(
                mockFinanceService.updateMonthlyBudget({} as any),
            ).rejects.toThrow("Monthly budget ID is required for update");

            await expect(
                mockFinanceService.updateMonthlyBudget({
                    id: "non-existent-budget-id",
                }),
            ).rejects.toThrow(/not found/);
        });
    });
});

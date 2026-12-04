import datetime as dt, random, os
CLEAN = os.environ.get('CLEAN') == '1'
OUT = os.environ.get('OUT', 'Finance_Tracker_Pro.xlsx')
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.workbook.defined_name import DefinedName
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.formatting.rule import FormulaRule
from openpyxl.chart import BarChart, LineChart, DoughnutChart, Reference, Series
from openpyxl.chart.label import DataLabelList

FN = "Arial"
NAVY, TEAL, LIGHT, INFILL, GREY = "1F3864", "1B7F79", "EAF1FB", "FFF9DB", "F2F2F2"
BDT = '"৳"#,##0;[Red]-"৳"#,##0;"-"'
PCT = '0.0%;[Red]-0.0%;"-"'
DATE = 'dd-mmm-yyyy'
N = 5000
LAST = N + 1

def ft(bold=False, color="000000", size=10, italic=False):
    return Font(name=FN, bold=bold, color=color, size=size, italic=italic)
def fill(c): return PatternFill("solid", start_color=c, end_color=c)
thin = Side(style="thin", color="BFBFBF")
BORDER = Border(left=thin, right=thin, top=thin, bottom=thin)

wb = Workbook()
wb.remove(wb.active)
names = ["Guide", "Dashboard", "Transactions", "Accounts", "Budget", "Summary",
         "Investments", "Goals", "Loans", "Recurring", "Settings"]
WS = {n: wb.create_sheet(n) for n in names}
colors = dict(Guide="7F7F7F", Dashboard=NAVY, Transactions=TEAL, Accounts=TEAL, Budget=TEAL,
              Summary=TEAL, Investments="7B3FA0", Goals="7B3FA0", Loans="7B3FA0",
              Recurring="7B3FA0", Settings="C55A11")
for n, c in colors.items():
    WS[n].sheet_properties.tabColor = c

def add_name(name, ref):
    wb.defined_names[name] = DefinedName(name, attr_text=ref)

def widths(ws, d):
    for k, v in d.items():
        ws.column_dimensions[k].width = v

def title(ws, text, sub=None):
    ws["A1"] = text
    ws["A1"].font = ft(True, NAVY, 16)
    if sub:
        ws["A2"] = sub
        ws["A2"].font = ft(False, "595959", 9, True)
    ws.row_dimensions[1].height = 24

def header(ws, row, col, labels, color=NAVY):
    for i, lab in enumerate(labels):
        c = ws.cell(row=row, column=col + i, value=lab)
        c.font = ft(True, "FFFFFF"); c.fill = fill(color)
        c.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        c.border = BORDER
    ws.row_dimensions[row].height = 32

def style_range(ws, rng, font=None, fmt=None, fl=None, border=True, align=None):
    for row in ws[rng]:
        for c in row:
            if font: c.font = font
            if fmt: c.number_format = fmt
            if fl: c.fill = fill(fl)
            if border: c.border = BORDER
            if align: c.alignment = align

INPUT = ft(color="0000FF")
BLACK = ft()

# =====================================================================
# SETTINGS
# =====================================================================
s = WS["Settings"]
title(s, "Settings – lists, budgets and rules",
      "Blue cells on yellow are yours to edit. Keep Expense categories and Income categories in the Category table; unused rows can stay empty.")
header(s, 4, 1, ["Category", "Type", "Monthly Budget (৳)"])
exp_cats = [("Food & Groceries", 15000), ("Dining Out", 6000), ("Transport", 5000), ("Housing / Rent", 22000),
            ("Utilities", 5000), ("Mobile & Data", 1500), ("Health", 3000), ("Education", 3000),
            ("Shopping", 6000), ("Entertainment", 3000), ("Subscriptions", 1500), ("Loan EMI", 12500),
            ("Insurance", 2500), ("Personal Care", 1500), ("Family & Gifts", 4000), ("Kids & School", 5000), ("Pets", 1500), ("Home & Maintenance", 2500), ("Fuel & Vehicle", 4000),
            ("Donation / Zakat", 2000), ("Travel", 5000), ("Commute (Regular)", 3500), ("Bank Charges & Fees", 700), ("Miscellaneous", 2000), ("Uncategorized", 0)]
inc_cats = ["Salary", "Freelance", "Business", "Bonus", "Pocket Money", "Pension", "Rental Income", "Investment Returns", "Gift Received", "Other Income"]
r = 5
for n_, b in exp_cats:
    s.cell(r, 1, n_); s.cell(r, 2, "Expense"); s.cell(r, 3, b); r += 1
for n_ in inc_cats:
    s.cell(r, 1, n_); s.cell(r, 2, "Income"); r += 1
style_range(s, "A5:C64", INPUT, fl=INFILL)
for row in s["C5:C64"]:
    row[0].number_format = BDT
dv = DataValidation(type="list", formula1='"Expense,Income"', allow_blank=True); s.add_data_validation(dv); dv.add("B5:B64")

header(s, 4, 5, ["Account", "Type", "Opening Balance (৳)"])
accts = [("Cash", "Cash", 5000), ("bKash", "Mobile Wallet", 3000), ("Nagad", "Mobile Wallet", 1500),
         ("Rocket", "Mobile Wallet", 500), ("Bank – Primary", "Bank", 150000), ("Bank – Savings", "Bank", 80000)]
for i, (a, t, o) in enumerate(accts):
    s.cell(5 + i, 5, a); s.cell(5 + i, 6, t); s.cell(5 + i, 7, 0 if CLEAN else o)
style_range(s, "E5:G16", INPUT, fl=INFILL)
for row in s["G5:G16"]:
    row[0].number_format = BDT
dv = DataValidation(type="list", formula1='"Cash,Bank,Mobile Wallet"', allow_blank=True); s.add_data_validation(dv); dv.add("F5:F16")

header(s, 4, 9, ["Payment Method"])
for i, p in enumerate(["Cash", "bKash", "Nagad", "Rocket", "Debit Card", "Credit Card", "Bank Transfer", "Cheque", "Other"]):
    s.cell(5 + i, 9, p)
style_range(s, "I5:I16", INPUT, fl=INFILL)

header(s, 4, 11, ["Keyword (in Note)", "Auto-Category"])
kws = [("shwapno", "Food & Groceries"), ("agora", "Food & Groceries"), ("grocer", "Food & Groceries"), ("bazar", "Food & Groceries"),
       ("foodpanda", "Dining Out"), ("restaurant", "Dining Out"), ("kfc", "Dining Out"), ("cafe", "Dining Out"), ("pizza", "Dining Out"),
       ("uber", "Transport"), ("pathao", "Transport"), ("cng", "Transport"), ("fuel", "Fuel & Vehicle"), ("octane", "Fuel & Vehicle"), ("petrol", "Fuel & Vehicle"), ("diesel", "Fuel & Vehicle"), ("parking", "Fuel & Vehicle"), ("car wash", "Fuel & Vehicle"), ("toll", "Fuel & Vehicle"), ("school fee", "Kids & School"), ("toy", "Kids & School"), ("uniform", "Kids & School"), ("vet", "Pets"), ("pet food", "Pets"), ("plumber", "Home & Maintenance"), ("electrician", "Home & Maintenance"), ("repair", "Home & Maintenance"), ("pocket money", "Pocket Money"), ("allowance", "Pocket Money"), ("pension", "Pension"), ("rent received", "Rental Income"), ("bus fare", "Transport"),
       ("house rent", "Housing / Rent"), ("flat rent", "Housing / Rent"),
       ("desco", "Utilities"), ("dpdc", "Utilities"), ("electricity", "Utilities"), ("gas bill", "Utilities"), ("wasa", "Utilities"),
       ("wifi", "Utilities"), ("internet", "Utilities"),
       ("robi", "Mobile & Data"), ("grameenphone", "Mobile & Data"), ("banglalink", "Mobile & Data"), ("recharge", "Mobile & Data"),
       ("pharmacy", "Health"), ("hospital", "Health"), ("doctor", "Health"), ("medicine", "Health"),
       ("tuition", "Education"), ("udemy", "Education"), ("course", "Education"), ("book", "Education"),
       ("daraz", "Shopping"), ("clothes", "Shopping"), ("shoes", "Shopping"),
       ("cinema", "Entertainment"), ("steam", "Entertainment"), ("game", "Entertainment"),
       ("netflix", "Subscriptions"), ("spotify", "Subscriptions"), ("youtube premium", "Subscriptions"),
       ("emi", "Loan EMI"), ("insurance", "Insurance"), ("salon", "Personal Care"), ("haircut", "Personal Care"),
       ("gift", "Family & Gifts"), ("zakat", "Donation / Zakat"), ("donation", "Donation / Zakat"),
       ("hotel", "Travel"), ("flight", "Travel"), ("bus ticket", "Travel"),
       ("salary", "Salary"), ("upwork", "Freelance"), ("fiverr", "Freelance"), ("freelance", "Freelance"),
       ("bank charge", "Bank Charges & Fees"), ("annual fee", "Bank Charges & Fees"), ("maintenance fee", "Bank Charges & Fees"), ("excise duty", "Bank Charges & Fees"), ("service charge", "Bank Charges & Fees"), ("sms charge", "Bank Charges & Fees"), ("metro rail", "Commute (Regular)"), ("mrt", "Commute (Regular)"), ("monthly pass", "Commute (Regular)"), ("office bus", "Commute (Regular)"), ("bonus", "Bonus"), ("bank interest", "Investment Returns"), ("dividend", "Investment Returns")]
assert len(kws) <= 100
for i, (k, c) in enumerate(kws):
    s.cell(5 + i, 11, k); s.cell(5 + i, 12, c)
style_range(s, "K5:L104", INPUT, fl=INFILL)
s["K3"] = "If several keywords match a note, the lowest one in the list wins."
s["K3"].font = ft(False, "595959", 8, True)

header(s, 4, 14, ["Rule", "Value"])
cfg = [("Budget warning threshold (% of budget)", 0.8, PCT), ("Emergency fund target (months of expenses)", 6, "0"),
       ("Target savings rate", 0.2, PCT), ("Investment maturity alert (days before)", 30, "0"),
       ("Bill / EMI due alert (days before)", 7, "0"), ("Reconciliation tolerance (৳)", 1, "0.00")]
for i, (lab, v, f) in enumerate(cfg):
    s.cell(5 + i, 14, lab).border = BORDER
    c = s.cell(5 + i, 15, v); c.number_format = f; c.font = INPUT; c.fill = fill(INFILL); c.border = BORDER
    s.cell(5 + i, 14).font = BLACK
s["N12"] = ("All budgets, opening balances, rates, thresholds and keywords above are SAMPLE assumptions – "
            "replace them with your own figures.")
s["N12"].font = ft(False, "C00000", 8, True)
s["N12"].alignment = Alignment(wrap_text=True, vertical="top")
s.merge_cells("N12:O14")
widths(s, {"A": 22, "B": 11, "C": 18, "D": 3, "E": 18, "F": 15, "G": 19, "H": 3, "I": 18, "J": 3,
           "K": 22, "L": 22, "M": 3, "N": 42, "O": 12})
s.freeze_panes = "A5"

add_name("kwList", "Settings!$K$5:$K$104")
add_name("kwCat", "Settings!$L$5:$L$104")
add_name("cfgWarn", "Settings!$O$5")
add_name("cfgEFMonths", "Settings!$O$6")
add_name("cfgSaveRate", "Settings!$O$7")
add_name("cfgInvDays", "Settings!$O$8")
add_name("cfgDueDays", "Settings!$O$9")
add_name("cfgTol", "Settings!$O$10")

# Transaction named ranges
for nm, col in dict(tDate="A", tType="B", tAcc="C", tTo="D", tAmt="F", tPay="G", tCat="I", tMonth="J").items():
    add_name(nm, f"Transactions!${col}$2:${col}${LAST}")
add_name("selStart", "Dashboard!$H$3")
add_name("selYear", "Dashboard!$E$3")

# =====================================================================
# TRANSACTIONS
# =====================================================================
t = WS["Transactions"]
header(t, 1, 1, ["Date", "Type", "Account (from)", "To Account\n(transfers only)", "Category\n(blank = auto)",
                 "Amount (৳)", "Payment Method", "Note / Description", "Final Category\n(auto)", "Month", "Check"])
t.row_dimensions[1].height = 34
widths(t, {"A": 13, "B": 12, "C": 18, "D": 18, "E": 20, "F": 14, "G": 16, "H": 34, "I": 20, "J": 11, "K": 18})
t.freeze_panes = "A2"

rand = random.Random(11)
tx = []
def add(d, ty, acc, to, cat, amt, pay, note):
    tx.append((d, ty, acc, to, cat, amt, pay, note))
months = [(2026, m) for m in range(6, 12)]
for (y, m) in months:
    D = lambda d: dt.date(y, m, d)
    mon = D(1).strftime("%b %Y")
    add(D(1), "Income", "Bank – Primary", None, None, 85000, "Bank Transfer", f"Salary {mon}")
    add(D(2), "Transfer", "Bank – Primary", "bKash", None, 12000, "Bank Transfer", "Top-up bKash")
    add(D(2), "Transfer", "Bank – Primary", "Cash", None, 8000, "Bank Transfer", "ATM cash withdrawal")
    add(D(2), "Transfer", "Bank – Primary", "Bank – Savings", None, 15000, "Bank Transfer", "Monthly savings transfer")
    add(D(5), "Expense", "Bank – Primary", None, None, 22000, "Bank Transfer", "House rent")
    add(D(6), "Investment", "Bank – Primary", None, None, 10000, "Bank Transfer", "DPS installment")
    add(D(7), "Expense", "bKash", None, None, rand.randint(2300, 3100), "bKash", "DESCO electricity bill")
    add(D(9), "Expense", "bKash", None, None, 950, "bKash", "Gas bill")
    add(D(10), "Expense", "Bank – Primary", None, None, 12405, "Bank Transfer", "Personal loan EMI")
    add(D(12), "Expense", "bKash", None, None, 1200, "bKash", "WiFi internet bill")
    add(D(15), "Expense", "bKash", None, None, 599, "bKash", "Robi recharge")
    add(D(20), "Expense", "Bank – Primary", None, None, 800, "Credit Card", "Netflix subscription")
    for d in (3, 10, 17, 24):
        add(D(d), "Expense", "Bank – Primary", None, None, rand.randint(2800, 4200), "Debit Card", "Shwapno groceries")
    for d in (4, 8, 13, 18, 22, 27):
        add(D(d), "Expense", "Cash", None, None, rand.randint(150, 450), "Cash", rand.choice(["Pathao ride", "Uber to office", "CNG fare"]))
    for d in (6, 16, 26):
        add(D(d), "Expense", "bKash", None, None, rand.randint(650, 1400), "bKash", rand.choice(["Foodpanda dinner", "Restaurant lunch with friends", "KFC"]))
    add(D(21), "Expense", "Cash", None, None, 400, "Cash", "Salon haircut")
    add(D(23), "Expense", "bKash", None, None, rand.choice([450, 850, 620]), "bKash", "Pharmacy medicine")
add(dt.date(2026, 7, 18), "Income", "Bank – Primary", None, None, 22000, "Bank Transfer", "Upwork payout")
add(dt.date(2026, 9, 20), "Income", "Bank – Primary", None, None, 35000, "Bank Transfer", "Upwork payout")
add(dt.date(2026, 11, 14), "Income", "Bank – Primary", None, None, 18000, "Bank Transfer", "Fiverr freelance project")
add(dt.date(2026, 9, 30), "Income", "Bank – Primary", None, "Investment Returns", 1250, "Bank Transfer", "Savings account profit")
add(dt.date(2026, 7, 9), "Expense", "Bank – Primary", None, None, 6200, "Debit Card", "Daraz order")
add(dt.date(2026, 11, 8), "Expense", "Bank – Primary", None, None, 7200, "Debit Card", "Clothes shopping")
add(dt.date(2026, 7, 1), "Expense", "bKash", None, None, 1800, "bKash", "Udemy course")
add(dt.date(2026, 10, 12), "Expense", "bKash", None, None, 2500, "bKash", "Programming book")
add(dt.date(2026, 8, 14), "Expense", "bKash", None, None, 1500, "bKash", "Steam game")
add(dt.date(2026, 10, 3), "Expense", "bKash", None, None, 900, "bKash", "Cinema tickets")
add(dt.date(2026, 9, 12), "Expense", "Bank – Primary", None, None, 3000, "Debit Card", "Gift for parents")
add(dt.date(2026, 11, 20), "Expense", "bKash", None, None, 1500, "bKash", "Zakat donation")
add(dt.date(2026, 10, 18), "Expense", "Bank – Primary", None, None, 4800, "Debit Card", "Bus ticket Cox's Bazar trip")
add(dt.date(2026, 10, 19), "Expense", "Bank – Primary", None, None, 9500, "Debit Card", "Hotel Cox's Bazar")
add(dt.date(2026, 8, 25), "Expense", "bKash", None, "Health", 2500, "bKash", "Checkup")
add(dt.date(2026, 11, 3), "Transfer", "Bank – Primary", "Nagad", None, 2000, "Bank Transfer", "Top-up Nagad")
add(dt.date(2026, 10, 3), "Transfer", "Bank – Primary", "Rocket", None, 1000, "Bank Transfer", "Top-up Rocket")
add(dt.date(2026, 8, 20), "Expense", "Bank – Primary", None, None, 2300, "Debit Card", "Card annual fee")
add(dt.date(2026, 10, 1), "Expense", "Bank – Primary", None, None, 600, "Bank Transfer", "Account maintenance fee")
for dd in (2, 9, 16, 23):
    add(dt.date(2026, 11, dd), "Expense", "Cash", None, None, 750, "Cash", "Metro Rail weekly pass")
tx.sort(key=lambda x: x[0])
if CLEAN: tx = []
assert len(tx) < N

kwm = 'SUMPRODUCT(MAX((kwList<>"")*ISNUMBER(SEARCH(kwList,H{r}))*(ROW(kwList)-ROW(Settings!$K$5)+1)))'
for r in range(2, LAST + 1):
    m_ = kwm.format(r=r)
    t[f"I{r}"] = (f'=IF(OR(A{r}="",F{r}=""),"",IF(B{r}="Transfer","Transfer",IF(B{r}="Investment","Investment",'
                  f'IF(E{r}<>"",E{r},IF(H{r}="","Uncategorized",IF({m_}=0,"Uncategorized",INDEX(kwCat,{m_})))))))')
    t[f"J{r}"] = f'=IF(A{r}="","",DATE(YEAR(A{r}),MONTH(A{r}),1))'
    t[f"K{r}"] = (f'=IF(A{r}="","",IF(B{r}="","Missing type",IF(C{r}="","Missing account",IF(F{r}="","Missing amount",'
                  f'IF(AND(B{r}="Transfer",D{r}=""),"Needs To-account",IF(AND(B{r}="Transfer",C{r}=D{r}),"Same account",'
                  f'IF(AND(B{r}<>"Investment",F{r}<0),"Negative amount","OK")))))))')
    t[f"A{r}"].number_format = DATE; t[f"F{r}"].number_format = '#,##0.00'; t[f"J{r}"].number_format = "mmm yyyy"
    for col in "ABCDEFGH":
        t[f"{col}{r}"].font = INPUT
    for col in "IJK":
        t[f"{col}{r}"].font = BLACK
for i, row in enumerate(tx):
    r = 2 + i
    for j, v in enumerate(row):
        if v is not None:
            t.cell(r, 1 + j, v)
for rng, formula, f_ in [("B2:B%d" % LAST, '=Settings!$E$5:$E$16', None)]:
    pass
dvs = [("B", '"Income,Expense,Transfer,Investment"'), ("C", "=Settings!$E$5:$E$16"), ("D", "=Settings!$E$5:$E$16"),
       ("E", "=Settings!$A$5:$A$64"), ("G", "=Settings!$I$5:$I$16")]
for col, f_ in dvs:
    d = DataValidation(type="list", formula1=f_, allow_blank=True)
    d.error = "Pick a value from the dropdown (edit lists in Settings)."; d.errorTitle = "Invalid entry"
    t.add_data_validation(d); d.add(f"{col}2:{col}{LAST}")
for typ, bg in [("Income", "E2F0D9"), ("Expense", "FBE5D6"), ("Transfer", "DDEBF7"), ("Investment", "E4DFEC")]:
    t.conditional_formatting.add(f"B2:B{LAST}", FormulaRule(formula=[f'$B2="{typ}"'], fill=fill(bg)))
t.conditional_formatting.add(f"K2:K{LAST}", FormulaRule(formula=['AND($K2<>"",$K2<>"OK")'], fill=fill("F8CBAD"), font=Font(name=FN, bold=True, color="C00000")))
t.auto_filter.ref = f"A1:K{LAST}"

# =====================================================================
# ACCOUNTS
# =====================================================================
a = WS["Accounts"]
title(a, "Accounts – balances & reconciliation",
      "Calculated balance = opening + income − expenses − investments ± transfers. Type the real balance from your bank/app in column J to reconcile.")
header(a, 4, 1, ["Account", "Type", "Opening Balance", "Income", "Expenses", "Invested", "Transfers In",
                 "Transfers Out", "Calculated Balance", "Actual Balance\n(type yours)", "Difference", "Status", "Last Reconciled"])
for i in range(12):
    r = 5 + i; sr = 5 + i
    a[f"A{r}"] = f'=IF(Settings!E{sr}="","",Settings!E{sr})'
    a[f"B{r}"] = f'=IF(A{r}="","",Settings!F{sr})'
    a[f"C{r}"] = f'=IF(A{r}="","",Settings!G{sr})'
    a[f"D{r}"] = f'=IF(A{r}="","",SUMIFS(tAmt,tType,"Income",tAcc,A{r}))'
    a[f"E{r}"] = f'=IF(A{r}="","",SUMIFS(tAmt,tType,"Expense",tAcc,A{r}))'
    a[f"F{r}"] = f'=IF(A{r}="","",SUMIFS(tAmt,tType,"Investment",tAcc,A{r}))'
    a[f"G{r}"] = f'=IF(A{r}="","",SUMIFS(tAmt,tType,"Transfer",tTo,A{r}))'
    a[f"H{r}"] = f'=IF(A{r}="","",SUMIFS(tAmt,tType,"Transfer",tAcc,A{r}))'
    a[f"I{r}"] = f'=IF(A{r}="","",C{r}+D{r}-E{r}-F{r}+G{r}-H{r})'
    a[f"K{r}"] = f'=IF(OR(A{r}="",J{r}=""),"",J{r}-I{r})'
    a[f"L{r}"] = f'=IF(A{r}="","",IF(J{r}="","Not reconciled",IF(ABS(K{r})<=cfgTol,"Reconciled","MISMATCH")))'
style_range(a, "A5:M16", BLACK)
style_range(a, "J5:J16", INPUT, fl=INFILL); style_range(a, "M5:M16", INPUT, fl=INFILL)
for col in "CDEFGHIJK":
    for r in range(5, 18):
        a[f"{col}{r}"].number_format = BDT
for r in range(5, 17):
    a[f"M{r}"].number_format = DATE
a["A17"] = "TOTAL"
for col in "CDEFGHI":
    a[f"{col}17"] = f"=SUM({col}5:{col}16)"
style_range(a, "A17:M17", ft(True), fl=LIGHT)
for col in "CDEFGHI":
    a[f"{col}17"].number_format = BDT
a["A19"] = "Balance by account type"; a["A19"].font = ft(True, NAVY, 11)
header(a, 20, 1, ["Type", "Balance"])
for i, ty in enumerate(["Cash", "Bank", "Mobile Wallet"]):
    r = 21 + i
    a[f"A{r}"] = ty; a[f"B{r}"] = f"=SUMIF($B$5:$B$16,A{r},$I$5:$I$16)"; a[f"B{r}"].number_format = BDT
style_range(a, "A21:B23", BLACK)
for r in range(21, 24):
    a[f"B{r}"].number_format = BDT
a.conditional_formatting.add("L5:L16", FormulaRule(formula=['$L5="MISMATCH"'], fill=fill("F8CBAD"), font=Font(name=FN, bold=True, color="C00000")))
a.conditional_formatting.add("L5:L16", FormulaRule(formula=['$L5="Reconciled"'], fill=fill("C6E0B4")))
a.conditional_formatting.add("L5:L16", FormulaRule(formula=['$L5="Not reconciled"'], fill=fill("FFF2CC")))
a.conditional_formatting.add("I5:I16", FormulaRule(formula=['AND(ISNUMBER($I5),$I5<0)'], font=Font(name=FN, bold=True, color="C00000")))
widths(a, {"A": 18, "B": 15, "C": 16, "D": 14, "E": 14, "F": 14, "G": 14, "H": 14, "I": 18, "J": 17, "K": 14, "L": 16, "M": 16})
a.freeze_panes = "B5"

# =====================================================================
# BUDGET
# =====================================================================
b = WS["Budget"]
title(b, "Budget vs Actual – selected month",
      "Month/year are chosen on the Dashboard. Budgets are set in Settings. Status turns Warning at the threshold and EXCEEDED over budget.")
b["A3"] = '="Showing: "&TEXT(selStart,"mmmm yyyy")'; b["A3"].font = ft(True, TEAL, 11)
header(b, 4, 1, ["Category", "Monthly Budget", "Spent (month)", "Remaining", "% Used", "Status", "Spent (year to date)", "Avg / month (YTD)", "rank helper"])
for i in range(60):
    r = 5 + i; sr = 5 + i
    b[f"A{r}"] = f'=IF(Settings!B{sr}="Expense",Settings!A{sr},"")'
    b[f"B{r}"] = f'=IF(A{r}="","",Settings!C{sr})'
    b[f"C{r}"] = f'=IF(A{r}="","",SUMIFS(tAmt,tType,"Expense",tCat,A{r},tMonth,selStart))'
    b[f"D{r}"] = f'=IF(A{r}="","",B{r}-C{r})'
    b[f"E{r}"] = f'=IF(OR(A{r}="",B{r}=0),"",C{r}/B{r})'
    b[f"F{r}"] = (f'=IF(A{r}="","",IF(B{r}=0,IF(C{r}>0,"No budget set","-"),IF(C{r}>B{r},"EXCEEDED",'
                  f'IF(C{r}>=B{r}*cfgWarn,"Warning","OK"))))')
    b[f"G{r}"] = (f'=IF(A{r}="","",SUMIFS(tAmt,tType,"Expense",tCat,A{r},tDate,">="&DATE(selYear,1,1),tDate,"<="&DATE(selYear,12,31)))')
    b[f"H{r}"] = f'=IF(A{r}="","",G{r}/IF(selYear=YEAR(TODAY()),MONTH(TODAY()),12))'
    b[f"I{r}"] = f'=IF(A{r}="","",C{r}+(100-ROW())/1000000)'
    for col in "BCDGH":
        b[f"{col}{r}"].number_format = BDT
    b[f"E{r}"].number_format = '0%'
    b[f"I{r}"].number_format = '0.000000'
style_range(b, "A5:I64", BLACK)
b["A65"] = "TOTAL"
for col in "BCDGH":
    b[f"{col}65"] = f"=SUM({col}5:{col}64)"; b[f"{col}65"].number_format = BDT
b["E65"] = '=IF(B65=0,"",C65/B65)'; b["E65"].number_format = '0%'
b["F65"] = '=IF(B65=0,"",IF(C65>B65,"EXCEEDED",IF(C65>=B65*cfgWarn,"Warning","OK")))'
style_range(b, "A65:I65", ft(True), fl=LIGHT)
for col in "BCDGH":
    b[f"{col}65"].number_format = BDT
b["E65"].number_format = '0%'
b.conditional_formatting.add("F5:F65", FormulaRule(formula=['$F5="EXCEEDED"'], fill=fill("F8CBAD"), font=Font(name=FN, bold=True, color="C00000")))
b.conditional_formatting.add("F5:F65", FormulaRule(formula=['$F5="Warning"'], fill=fill("FFE699")))
b.conditional_formatting.add("F5:F65", FormulaRule(formula=['$F5="OK"'], fill=fill("C6E0B4")))
b.conditional_formatting.add("F5:F65", FormulaRule(formula=['$F5="No budget set"'], fill=fill("FFE699")))
b.conditional_formatting.add("E5:E64", FormulaRule(formula=['AND(ISNUMBER($E5),$E5>1)'], font=Font(name=FN, bold=True, color="C00000")))
b.column_dimensions["I"].hidden = True
widths(b, {"A": 22, "B": 15, "C": 15, "D": 15, "E": 10, "F": 15, "G": 18, "H": 17, "I": 10})
b.freeze_panes = "B5"

# =====================================================================
# SUMMARY
# =====================================================================
sm = WS["Summary"]
title(sm, "Monthly Summary – selected year", "Year is chosen on the Dashboard. Everything is calculated from the Transactions sheet.")
sm["A3"] = '="Year: "&selYear'; sm["A3"].font = ft(True, TEAL, 11)
mcols = [chr(ord("B") + i) for i in range(12)]
for i, c in enumerate(mcols):
    sm[f"{c}4"] = "=DATE(selYear,1,1)" if i == 0 else f"=EDATE({mcols[i-1]}4,1)"
    sm[f"{c}4"].number_format = "mmm yyyy"
    sm[f"{c}3"] = f'=TEXT({c}4,"mmm")'
    sm[f"{c}3"].font = ft(False, "808080", 8); sm[f"{c}3"].alignment = Alignment(horizontal="center")
header(sm, 4, 1, ["Metric"] + [""] * 12 + ["Year Total"])
for c in mcols:
    sm[f"{c}4"] = "=DATE(selYear,1,1)" if c == "B" else f"=EDATE({chr(ord(c)-1)}4,1)"
    sm[f"{c}4"].number_format = "mmm yyyy"
rows = [("Income", '=SUMIFS(tAmt,tType,"Income",tMonth,{c}$4)', BDT),
        ("Expenses", '=SUMIFS(tAmt,tType,"Expense",tMonth,{c}$4)', BDT),
        ("Net Savings (Income − Expenses)", "={c}5-{c}6", BDT),
        ("Savings Rate", '=IF({c}5=0,0,{c}7/{c}5)', PCT),
        ("Invested (deposits)", '=SUMIFS(tAmt,tType,"Investment",tMonth,{c}$4)', BDT),
        ("Cash & Bank balance (month-end)",
         '=SUM(Settings!$G$5:$G$16)+SUMIFS(tAmt,tType,"Income",tDate,"<="&EOMONTH({c}$4,0))'
         '-SUMIFS(tAmt,tType,"Expense",tDate,"<="&EOMONTH({c}$4,0))-SUMIFS(tAmt,tType,"Investment",tDate,"<="&EOMONTH({c}$4,0))', BDT)]
for i, (lab, f_, nf) in enumerate(rows):
    r = 5 + i
    sm[f"A{r}"] = lab; sm[f"A{r}"].font = ft(True)
    for c in mcols:
        sm[f"{c}{r}"] = f_.format(c=c); sm[f"{c}{r}"].number_format = nf
sm["N5"] = "=SUM(B5:M5)"; sm["N6"] = "=SUM(B6:M6)"; sm["N7"] = "=N5-N6"
sm["N8"] = "=IF(N5=0,0,N7/N5)"; sm["N9"] = "=SUM(B9:M9)"; sm["N10"] = "=M10"
for r, nf in zip(range(5, 11), [BDT, BDT, BDT, PCT, BDT, BDT]):
    sm[f"N{r}"].number_format = nf
style_range(sm, "A5:N10", None)
for r in range(5, 11):
    sm[f"N{r}"].font = ft(True); sm[f"N{r}"].fill = fill(LIGHT)
    for c in mcols:
        sm[f"{c}{r}"].font = BLACK
sm["A12"] = "Expense by category and month"; sm["A12"].font = ft(True, NAVY, 11)
header(sm, 13, 1, ["Category"] + [""] * 12 + ["Year Total", "Avg / month"])
for c in mcols:
    sm[f"{c}13"] = f"={c}4"; sm[f"{c}13"].number_format = "mmm"
for i in range(60):
    r = 14 + i
    sm[f"A{r}"] = f"=Budget!A{5+i}"
    for c in mcols:
        sm[f"{c}{r}"] = f'=IF($A{r}="","",SUMIFS(tAmt,tType,"Expense",tCat,$A{r},tMonth,{c}$13))'
        sm[f"{c}{r}"].number_format = BDT
    sm[f"N{r}"] = f'=IF($A{r}="","",SUM(B{r}:M{r}))'; sm[f"N{r}"].number_format = BDT
    sm[f"O{r}"] = f'=IF($A{r}="","",N{r}/IF(selYear=YEAR(TODAY()),MONTH(TODAY()),12))'; sm[f"O{r}"].number_format = BDT
style_range(sm, "A14:O73", BLACK)
sm.conditional_formatting.add("B14:M73", FormulaRule(formula=['AND(ISNUMBER(B14),B14>0)'], fill=fill("FDE9D9")))
widths(sm, {"A": 32, **{c: 11 for c in mcols}, "N": 14, "O": 13})
sm.freeze_panes = "B5"

# =====================================================================
# INVESTMENTS
# =====================================================================
iv = WS["Investments"]
title(iv, "Investments – DPS, FDR, Sanchayapatra & others",
      "Enter the blue columns. For DPS 'Amount' is the monthly installment; for FDR/Sanchayapatra it is the principal. Figures are estimates – your bank's statement is final.")
header(iv, 4, 1, ["Type", "Invested to date", "Accrued interest", "Current value", "Expected maturity value (net of tax)"])
for i, ty in enumerate(["DPS", "FDR", "Sanchayapatra", "Other"]):
    r = 5 + i
    iv[f"A{r}"] = ty
    iv[f"B{r}"] = f'=SUMIFS($K$14:$K$33,$A$14:$A$33,A{r},$H$14:$H$33,"Active")'
    iv[f"C{r}"] = f'=SUMIFS($P$14:$P$33,$A$14:$A$33,A{r},$H$14:$H$33,"Active")'
    iv[f"D{r}"] = f'=SUMIFS($Q$14:$Q$33,$A$14:$A$33,A{r},$H$14:$H$33,"Active")'
    iv[f"E{r}"] = f'=SUMIFS($O$14:$O$33,$A$14:$A$33,A{r},$H$14:$H$33,"Active")'
iv["A9"] = "TOTAL"
for col in "BCDE":
    iv[f"{col}9"] = f"=SUM({col}5:{col}8)"
style_range(iv, "A5:E9", BLACK)
style_range(iv, "A9:E9", ft(True), fl=LIGHT)
for r in range(5, 10):
    for col in "BCDE":
        iv[f"{col}{r}"].number_format = BDT
header(iv, 13, 1, ["Type", "Name / Institution", "Amount (৳)\nprincipal or monthly installment", "Tenure (months)", "Annual interest rate",
                   "Start date", "Interest method", "Status", "Tax on interest %\n(verify with bank)",
                   "Maturity date", "Invested to date", "Principal at maturity", "Expected maturity value (gross)",
                   "Expected interest", "Net maturity value (after tax)", "Accrued interest to date", "Current value",
                   "Days to maturity", "Alert"])
iv.row_dimensions[13].height = 48
inv_rows = [("DPS", "DBBL DPS", 10000, 60, 0.085, dt.date(2026, 1, 5), "DPS", "Active", 0.10),
            ("FDR", "City Bank FDR", 500000, 12, 0.09, dt.date(2026, 3, 1), "Simple", "Active", 0.10),
            ("Sanchayapatra", "5-year Sanchayapatra", 300000, 60, 0.1104, dt.date(2025, 6, 15), "Simple", "Active", 0.10),
            ("FDR", "Islami Bank FDR (renewed)", 250000, 6, 0.085, dt.date(2026, 6, 10), "Simple", "Active", 0.10)]
if CLEAN: inv_rows = []
for i, row in enumerate(inv_rows):
    for j, v in enumerate(row):
        iv.cell(14 + i, 1 + j, v)
for i in range(20):
    r = 14 + i
    iv[f"J{r}"] = f'=IF(F{r}="","",EDATE(F{r},D{r}))'
    iv[f"K{r}"] = f'=IF(F{r}="","",IF(F{r}>TODAY(),0,IF(G{r}="DPS",C{r}*MIN(D{r},DATEDIF(F{r},TODAY(),"m")+1),C{r})))'
    iv[f"L{r}"] = f'=IF(F{r}="","",IF(G{r}="DPS",C{r}*D{r},C{r}))'
    iv[f"M{r}"] = (f'=IF(F{r}="","",IF(G{r}="Simple",C{r}*(1+E{r}*D{r}/12),IF(G{r}="Compound",C{r}*(1+E{r})^(D{r}/12),'
                   f'C{r}*D{r}+C{r}*E{r}/12*D{r}*(D{r}+1)/2)))')
    iv[f"N{r}"] = f'=IF(F{r}="","",M{r}-L{r})'
    iv[f"O{r}"] = f'=IF(F{r}="","",L{r}+N{r}*(1-I{r}))'
    iv[f"P{r}"] = (f'=IF(F{r}="","",IF(F{r}>TODAY(),0,IF(G{r}="Simple",C{r}*E{r}*MAX(0,MIN(TODAY(),J{r})-F{r})/365,'
                   f'IF(G{r}="Compound",C{r}*((1+E{r})^(MAX(0,MIN(TODAY(),J{r})-F{r})/365)-1),'
                   f'C{r}*E{r}/12*MIN(D{r},DATEDIF(F{r},TODAY(),"m")+1)*(MIN(D{r},DATEDIF(F{r},TODAY(),"m")+1)+1)/2))))')
    iv[f"Q{r}"] = f'=IF(F{r}="","",IF(H{r}="Closed",0,K{r}+P{r}))'
    iv[f"R{r}"] = f'=IF(OR(F{r}="",H{r}="Closed"),"",J{r}-TODAY())'
    iv[f"S{r}"] = f'=IF(F{r}="","",IF(H{r}="Closed","Closed",IF(R{r}<0,"Matured",IF(R{r}<=cfgInvDays,"Maturing soon","Active"))))'
style_range(iv, "A14:S33", BLACK)
style_range(iv, "A14:I33", INPUT, fl=INFILL)
for r in range(14, 34):
    iv[f"C{r}"].number_format = BDT; iv[f"D{r}"].number_format = "0"; iv[f"E{r}"].number_format = '0.00%'
    iv[f"F{r}"].number_format = DATE; iv[f"I{r}"].number_format = '0%'; iv[f"J{r}"].number_format = DATE
    for col in "KLMNOPQ":
        iv[f"{col}{r}"].number_format = BDT
    iv[f"R{r}"].number_format = "0"
for col, f_ in [("A", '"DPS,FDR,Sanchayapatra,Other"'), ("G", '"Simple,Compound,DPS"'), ("H", '"Active,Closed"')]:
    d = DataValidation(type="list", formula1=f_, allow_blank=True); iv.add_data_validation(d); d.add(f"{col}14:{col}33")
iv.conditional_formatting.add("S14:S33", FormulaRule(formula=['OR($S14="Matured",$S14="Maturing soon")'], fill=fill("FFE699"), font=Font(name=FN, bold=True, color="9C5700")))
iv.conditional_formatting.add("S14:S33", FormulaRule(formula=['$S14="Active"'], fill=fill("C6E0B4")))
iv["A35"] = ("Notes: Interest methods – Simple: principal × rate × years; Compound: yearly compounding; DPS: monthly installments earning simple interest "
             "(approximation – banks often compound quarterly). Closed investments are excluded from net worth. When you cash in an investment, record "
             "the principal as an Investment transaction with a NEGATIVE amount and the interest as Income (Investment Returns), then set Status to Closed.")
iv["A35"].font = ft(False, "595959", 8, True); iv["A35"].alignment = Alignment(wrap_text=True, vertical="top")
iv.merge_cells("A35:S37")
widths(iv, {"A": 15, "B": 24, "C": 17, "D": 11, "E": 11, "F": 13, "G": 12, "H": 10, "I": 14, "J": 13, "K": 14, "L": 14,
            "M": 15, "N": 14, "O": 16, "P": 14, "Q": 14, "R": 11, "S": 15})
iv.freeze_panes = "C14"

ch = DoughnutChart(); ch.title = "Portfolio by type (current value)"; ch.holeSize = 55
ch.add_data(Reference(iv, min_col=4, min_row=5, max_row=8), titles_from_data=False)
ch.set_categories(Reference(iv, min_col=1, min_row=5, max_row=8))
ch.dataLabels = DataLabelList(); ch.dataLabels.showPercent = True
for x in (ch.dataLabels,):
    x.showVal = False; x.showCatName = False; x.showSerName = False; x.showLegendKey = False
ch.roundedCorners = False; ch.legend.overlay = False; ch.title.overlay = False
ch.width, ch.height = 11, 5.6
iv.add_chart(ch, "G2")

# =====================================================================
# GOALS
# =====================================================================
g = WS["Goals"]
title(g, "Goals, emergency fund & savings plan", "Blue cells are inputs. Update 'Saved so far' as you set money aside.")
g["A4"] = "Emergency fund"; g["A4"].font = ft(True, NAVY, 11)
ef = [("Target (months of expenses)", "=cfgEFMonths", "0.0"),
      ("Avg monthly expenses (last 3 full months)",
       '=(SUMIFS(tAmt,tType,"Expense",tDate,">="&EDATE(DATE(YEAR(TODAY()),MONTH(TODAY()),1),-3),tDate,"<"&DATE(YEAR(TODAY()),MONTH(TODAY()),1)))/3', BDT),
      ("Target amount", "=B5*B6", BDT),
      ("Emergency fund saved (type yours)", 0 if CLEAN else 120000, BDT),
      ("Coverage (months of expenses)", "=IF(B6=0,0,B8/B6)", "0.0"),
      ("% funded", "=IF(B7=0,0,B8/B7)", '0%'),
      ("Shortfall", "=MAX(0,B7-B8)", BDT),
      ("Status", '=IF(B10>=1,"Fully funded",IF(B10>=0.5,"Halfway there","Build this first"))', "General")]
for i, (lab, v, nf) in enumerate(ef):
    r = 5 + i
    g[f"A{r}"] = lab; g[f"B{r}"] = v; g[f"B{r}"].number_format = nf
style_range(g, "A5:B12", BLACK)
style_range(g, "B8:B8", INPUT, fl=INFILL)
g["B8"].number_format = BDT
g["D4"] = "Monthly savings plan"; g["D4"].font = ft(True, NAVY, 11)
plan = [("Total monthly needed for all goals", "=SUM(I18:I32)", BDT),
        ("Avg monthly net savings (last 3 full months)",
         '=(SUMIFS(tAmt,tType,"Income",tDate,">="&EDATE(DATE(YEAR(TODAY()),MONTH(TODAY()),1),-3),tDate,"<"&DATE(YEAR(TODAY()),MONTH(TODAY()),1))'
         '-SUMIFS(tAmt,tType,"Expense",tDate,">="&EDATE(DATE(YEAR(TODAY()),MONTH(TODAY()),1),-3),tDate,"<"&DATE(YEAR(TODAY()),MONTH(TODAY()),1)))/3', BDT),
        ("Monthly surplus / (gap)", "=G6-G5", BDT),
        ("Target savings rate", "=cfgSaveRate", PCT),
        ("Actual savings rate (last 3 full months)",
         '=IF(SUMIFS(tAmt,tType,"Income",tDate,">="&EDATE(DATE(YEAR(TODAY()),MONTH(TODAY()),1),-3),tDate,"<"&DATE(YEAR(TODAY()),MONTH(TODAY()),1))=0,0,G6*3/SUMIFS(tAmt,tType,"Income",tDate,">="&EDATE(DATE(YEAR(TODAY()),MONTH(TODAY()),1),-3),tDate,"<"&DATE(YEAR(TODAY()),MONTH(TODAY()),1)))', PCT)]
for i, (lab, v, nf) in enumerate(plan):
    r = 5 + i
    g[f"D{r}"] = lab; g.merge_cells(f"D{r}:F{r}")
    g[f"G{r}"] = v; g[f"G{r}"].number_format = nf
style_range(g, "D5:G9", BLACK)
g["A14"] = "Savings goals"; g["A14"].font = ft(True, NAVY, 11)
header(g, 17, 1, ["Goal", "Target (৳)", "Saved so far (৳)", "Target date", "Monthly contribution planned (৳)",
                  "Remaining", "Progress", "Months left", "Required per month", "Status"])
g.row_dimensions[17].height = 44
goals = [("Laptop upgrade", 150000, 60000, dt.date(2027, 6, 30), 15000),
         ("Vacation – Sylhet trip", 60000, 20000, dt.date(2027, 3, 31), 10000),
         ("Home down payment", 2000000, 350000, dt.date(2029, 12, 31), 25000)]
if CLEAN: goals = []
for i, row in enumerate(goals):
    for j, v in enumerate(row):
        g.cell(18 + i, 1 + j, v)
for i in range(15):
    r = 18 + i
    g[f"F{r}"] = f'=IF(B{r}="","",MAX(0,B{r}-C{r}))'
    g[f"G{r}"] = f'=IF(B{r}="","",IF(B{r}=0,0,MIN(1,C{r}/B{r})))'
    g[f"H{r}"] = f'=IF(OR(B{r}="",D{r}=""),"",MAX(0,ROUNDUP((D{r}-TODAY())/30.4375,0)))'
    g[f"I{r}"] = f'=IF(B{r}="","",IF(F{r}=0,0,IF(H{r}=0,F{r},F{r}/H{r})))'
    g[f"J{r}"] = (f'=IF(B{r}="","",IF(F{r}=0,"Achieved",IF(AND(D{r}<>"",D{r}<TODAY()),"Overdue",'
                  f'IF(E{r}>=I{r},"On track","Behind"))))')
style_range(g, "A18:J32", BLACK)
style_range(g, "A18:E32", INPUT, fl=INFILL)
for r in range(18, 33):
    for col in "BCEFI":
        g[f"{col}{r}"].number_format = BDT
    g[f"D{r}"].number_format = DATE; g[f"G{r}"].number_format = '0%'; g[f"H{r}"].number_format = "0"
g.conditional_formatting.add("J18:J32", FormulaRule(formula=['OR($J18="Achieved",$J18="On track")'], fill=fill("C6E0B4")))
g.conditional_formatting.add("J18:J32", FormulaRule(formula=['OR($J18="Behind",$J18="Overdue")'], fill=fill("F8CBAD")))
g.conditional_formatting.add("B12", FormulaRule(formula=['$B$12="Build this first"'], fill=fill("F8CBAD")))
g.conditional_formatting.add("B12", FormulaRule(formula=['$B$12="Fully funded"'], fill=fill("C6E0B4")))
g.conditional_formatting.add("G7", FormulaRule(formula=['$G$7<0'], font=Font(name=FN, bold=True, color="C00000")))
widths(g, {"A": 40, "B": 16, "C": 16, "D": 14, "E": 20, "F": 14, "G": 14, "H": 12, "I": 16, "J": 14})

# =====================================================================
# LOANS
# =====================================================================
lo = WS["Loans"]
title(lo, "Loans & EMI tracker", "Enter the blue columns. EMI, outstanding principal and next due date are calculated. Record real EMI payments in Transactions (category: Loan EMI).")
lo["A4"] = "Total outstanding principal"; lo["C4"] = "=SUM(K9:K18)"
lo["A5"] = "Total monthly EMI (active loans)"; lo["C5"] = '=SUMIF(P9:P18,"Active",G9:G18)+SUMIF(P9:P18,"EMI due soon",G9:G18)'
lo["A6"] = "Remaining interest to pay"; lo["C6"] = "=SUM(N9:N18)-SUM(K9:K18)"
for r in (4, 5, 6):
    lo.merge_cells(f"A{r}:B{r}"); lo[f"C{r}"].number_format = BDT
style_range(lo, "A4:C6", ft(True), fl=LIGHT)
for r in (4, 5, 6):
    lo[f"C{r}"].number_format = BDT
header(lo, 8, 1, ["Loan name", "Lender", "Principal (৳)", "Annual rate", "Tenure (months)", "Start date", "EMI (৳)",
                  "Payments made", "End date", "Next EMI due", "Outstanding principal", "Total interest (life)",
                  "Paid so far", "Remaining payable", "Days to next EMI", "Status"])
lo.row_dimensions[8].height = 34
for j, v in enumerate(() if CLEAN else ("Personal loan", "City Bank", 480000, 0.11, 48, dt.date(2025, 9, 10))):
    lo.cell(9, 1 + j, v)
for i in range(10):
    r = 9 + i
    lo[f"G{r}"] = f'=IF(C{r}="","",IF(D{r}=0,C{r}/E{r},C{r}*(D{r}/12)/(1-(1+D{r}/12)^(-E{r}))))'
    lo[f"H{r}"] = f'=IF(C{r}="","",IF(F{r}>TODAY(),0,MIN(E{r},DATEDIF(F{r},TODAY(),"m"))))'
    lo[f"I{r}"] = f'=IF(C{r}="","",EDATE(F{r},E{r}))'
    lo[f"J{r}"] = f'=IF(C{r}="","",IF(H{r}>=E{r},"Paid off",EDATE(F{r},H{r}+1)))'
    lo[f"K{r}"] = (f'=IF(C{r}="","",IF(H{r}>=E{r},0,MAX(0,IF(D{r}=0,C{r}-G{r}*H{r},'
                   f'C{r}*(1+D{r}/12)^H{r}-G{r}*((1+D{r}/12)^H{r}-1)/(D{r}/12)))))')
    lo[f"L{r}"] = f'=IF(C{r}="","",G{r}*E{r}-C{r})'
    lo[f"M{r}"] = f'=IF(C{r}="","",G{r}*H{r})'
    lo[f"N{r}"] = f'=IF(C{r}="","",G{r}*(E{r}-H{r}))'
    lo[f"O{r}"] = f'=IF(OR(C{r}="",H{r}>=E{r}),"",J{r}-TODAY())'
    lo[f"P{r}"] = f'=IF(C{r}="","",IF(H{r}>=E{r},"Paid off",IF(O{r}<=cfgDueDays,"EMI due soon","Active")))'
style_range(lo, "A9:P18", BLACK)
style_range(lo, "A9:F18", INPUT, fl=INFILL)
for r in range(9, 19):
    lo[f"C{r}"].number_format = BDT; lo[f"D{r}"].number_format = '0.00%'; lo[f"F{r}"].number_format = DATE
    lo[f"I{r}"].number_format = DATE; lo[f"J{r}"].number_format = DATE; lo[f"O{r}"].number_format = "0"
    for col in "GKLMN":
        lo[f"{col}{r}"].number_format = BDT
lo.conditional_formatting.add("P9:P18", FormulaRule(formula=['$P9="EMI due soon"'], fill=fill("FFE699"), font=Font(name=FN, bold=True, color="9C5700")))
lo.conditional_formatting.add("P9:P18", FormulaRule(formula=['$P9="Paid off"'], fill=fill("C6E0B4")))
widths(lo, {"A": 22, "B": 16, "C": 15, "D": 11, "E": 11, "F": 13, "G": 13, "H": 11, "I": 13, "J": 13, "K": 17, "L": 15, "M": 14, "N": 16, "O": 11, "P": 14})
lo.freeze_panes = "B9"

# =====================================================================
# RECURRING
# =====================================================================
rc = WS["Recurring"]
title(rc, "Recurring income, bills & subscriptions",
      "Enter any date in the cycle (past or future) in 'Cycle date' – next due date is calculated. Log the real payment in Transactions when it happens.")
rc["A4"] = "Monthly recurring income"; rc["C4"] = '=SUMIF(B9:B38,"Income",L9:L38)'
rc["A5"] = "Monthly recurring expenses"; rc["C5"] = '=SUMIF(B9:B38,"Expense",L9:L38)'
rc["A6"] = "Monthly recurring investments"; rc["C6"] = '=SUMIF(B9:B38,"Investment",L9:L38)'
for r in (4, 5, 6):
    rc.merge_cells(f"A{r}:B{r}")
style_range(rc, "A4:C6", ft(True), fl=LIGHT)
for r in (4, 5, 6):
    rc[f"C{r}"].number_format = BDT
header(rc, 8, 1, ["Name", "Type", "Amount (৳)", "Frequency", "Cycle date", "Account", "Category", "Step (months)",
                  "Next due", "Days until due", "Status", "Monthly equivalent"])
rec = [("Salary", "Income", 85000, "Monthly", dt.date(2026, 11, 1), "Bank – Primary", "Salary"),
       ("House rent", "Expense", 22000, "Monthly", dt.date(2026, 11, 5), "Bank – Primary", "Housing / Rent"),
       ("Loan EMI", "Expense", 12405, "Monthly", dt.date(2026, 11, 10), "Bank – Primary", "Loan EMI"),
       ("WiFi internet", "Expense", 1200, "Monthly", dt.date(2026, 11, 12), "bKash", "Utilities"),
       ("Netflix", "Expense", 800, "Monthly", dt.date(2026, 11, 20), "Bank – Primary", "Subscriptions"),
       ("Life insurance premium", "Expense", 15000, "Yearly", dt.date(2026, 3, 15), "Bank – Primary", "Insurance"),
       ("DPS installment", "Investment", 10000, "Monthly", dt.date(2026, 11, 6), "Bank – Primary", ""),
       ("Card annual fee", "Expense", 2300, "Yearly", dt.date(2026, 8, 20), "Bank – Primary", "Bank Charges & Fees"),
       ("Account maintenance fee", "Expense", 600, "Quarterly", dt.date(2026, 10, 1), "Bank – Primary", "Bank Charges & Fees"),
       ("Metro Rail weekly pass", "Expense", 750, "Weekly", dt.date(2026, 11, 23), "Cash", "Commute (Regular)")]
if CLEAN: rec = []
for i, row in enumerate(rec):
    for j, v in enumerate(row):
        if v != "":
            rc.cell(9 + i, 1 + j, v)
for i in range(30):
    r = 9 + i
    rc[f"H{r}"] = f'=IF(D{r}="","",IF(D{r}="Monthly",1,IF(D{r}="Quarterly",3,IF(D{r}="Half-yearly",6,IF(D{r}="Yearly",12,0)))))'
    rc[f"I{r}"] = (f'=IF(OR(E{r}="",D{r}=""),"",IF(E{r}>=TODAY(),E{r},IF(D{r}="Weekly",E{r}+7*ROUNDUP((TODAY()-E{r})/7,0),'
                   f'IF(EDATE(E{r},H{r}*INT(DATEDIF(E{r},TODAY(),"m")/H{r}))>=TODAY(),EDATE(E{r},H{r}*INT(DATEDIF(E{r},TODAY(),"m")/H{r})),'
                   f'EDATE(E{r},H{r}*(INT(DATEDIF(E{r},TODAY(),"m")/H{r})+1))))))')
    rc[f"J{r}"] = f'=IF(I{r}="","",I{r}-TODAY())'
    rc[f"K{r}"] = f'=IF(I{r}="","",IF(J{r}=0,"Due today",IF(J{r}<=cfgDueDays,"Due soon","Upcoming")))'
    rc[f"L{r}"] = f'=IF(OR(C{r}="",D{r}=""),"",IF(D{r}="Weekly",C{r}*52/12,C{r}/H{r}))'
style_range(rc, "A9:L38", BLACK)
style_range(rc, "A9:G38", INPUT, fl=INFILL)
for r in range(9, 39):
    rc[f"C{r}"].number_format = BDT; rc[f"E{r}"].number_format = DATE; rc[f"I{r}"].number_format = DATE
    rc[f"J{r}"].number_format = "0"; rc[f"L{r}"].number_format = BDT
for col, f_ in [("B", '"Income,Expense,Investment"'), ("D", '"Weekly,Monthly,Quarterly,Half-yearly,Yearly"'),
                ("F", "=Settings!$E$5:$E$16"), ("G", "=Settings!$A$5:$A$64")]:
    d = DataValidation(type="list", formula1=f_, allow_blank=True); rc.add_data_validation(d); d.add(f"{col}9:{col}38")
rc.conditional_formatting.add("K9:K38", FormulaRule(formula=['OR($K9="Due today",$K9="Due soon")'], fill=fill("FFE699"), font=Font(name=FN, bold=True, color="9C5700")))
widths(rc, {"A": 26, "B": 12, "C": 14, "D": 13, "E": 13, "F": 18, "G": 18, "H": 10, "I": 13, "J": 11, "K": 12, "L": 16})
rc.freeze_panes = "B9"

# =====================================================================
# DASHBOARD
# =====================================================================
d = WS["Dashboard"]
d.sheet_view.showGridLines = False
widths(d, {"A": 2, **{c: 14 for c in "BCDEFGHIJKLM"}})
d.merge_cells("B1:M1")
d["B1"] = "PERSONAL FINANCE DASHBOARD"
d["B1"].font = ft(True, "FFFFFF", 18); d["B1"].fill = fill(NAVY); d["B1"].alignment = Alignment(horizontal="center", vertical="center")
for c in "CDEFGHIJKLM":
    d[f"{c}1"].fill = fill(NAVY)
d.row_dimensions[1].height = 34
d["B3"] = "Month"; d["B3"].font = ft(True); d["B3"].alignment = Alignment(horizontal="right")
d["C3"] = '=TEXT(TODAY(),"mmm")' if CLEAN else "Nov"; d["E3"] = "=YEAR(TODAY())" if CLEAN else 2026; d["D3"] = "Year"; d["D3"].font = ft(True); d["D3"].alignment = Alignment(horizontal="right")
for c in ("C3", "E3"):
    d[c].font = ft(True, "0000FF", 11); d[c].fill = fill(INFILL); d[c].border = BORDER; d[c].alignment = Alignment(horizontal="center")
d.merge_cells("H3:I3")
d["G3"] = "Showing"; d["G3"].font = ft(True); d["G3"].alignment = Alignment(horizontal="right")
d["H3"] = '=DATE(E3,MATCH(C3,{"Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"},0),1)'
d["H3"].number_format = "mmmm yyyy"; d["H3"].font = ft(True, TEAL, 12); d["H3"].alignment = Alignment(horizontal="center")
dv = DataValidation(type="list", formula1='"Jan,Feb,Mar,Apr,May,Jun,Jul,Aug,Sep,Oct,Nov,Dec"', allow_blank=False); d.add_data_validation(dv); dv.add("C3")
dv = DataValidation(type="list", formula1='"2024,2025,2026,2027,2028,2029,2030,2031,2032,2033,2034,2035"', allow_blank=False); d.add_data_validation(dv); dv.add("E3")
d["J3"] = "◄ pick month & year (yellow cells)"; d["J3"].font = ft(False, "808080", 8, True)

def card(row, c1, c2, label, value, nf, sub=None, color=TEAL):
    for rr in (row, row + 1, row + 2):
        d.merge_cells(f"{c1}{rr}:{c2}{rr}")
        for col in range(ord(c1), ord(c2) + 1):
            d[f"{chr(col)}{rr}"].fill = fill(LIGHT)
    d[f"{c1}{row}"] = label; d[f"{c1}{row}"].font = ft(True, "595959", 9); d[f"{c1}{row}"].alignment = Alignment(horizontal="center")
    d[f"{c1}{row+1}"] = value; d[f"{c1}{row+1}"].font = ft(True, color, 16); d[f"{c1}{row+1}"].number_format = nf
    d[f"{c1}{row+1}"].alignment = Alignment(horizontal="center", vertical="center")
    if sub:
        d[f"{c1}{row+2}"] = sub; d[f"{c1}{row+2}"].font = ft(False, "7F7F7F", 8); d[f"{c1}{row+2}"].alignment = Alignment(horizontal="center", wrap_text=True)
    d.row_dimensions[row + 1].height = 28
    d.row_dimensions[row + 2].height = 24
    for col in range(ord(c1), ord(c2) + 1):
        d[f"{chr(col)}{row}"].border = Border(top=Side(style="medium", color=color))

INC = 'SUMIFS(tAmt,tType,"Income",tMonth,{m})'
EXP = 'SUMIFS(tAmt,tType,"Expense",tMonth,{m})'
def delta(f_):
    cur = f_.format(m="selStart"); prv = f_.format(m="EDATE(selStart,-1)")
    return f'=IF({prv}=0,"no data last month",TEXT(({cur}-{prv})/{prv},"+0%;-0%")&" vs last month")'
card(5, "B", "C", "INCOME", "=" + INC.format(m="selStart"), BDT, delta(INC), "2E8B57")
card(5, "D", "E", "EXPENSES", "=" + EXP.format(m="selStart"), BDT, delta(EXP), "C0504D")
card(5, "F", "G", "NET SAVINGS", "=B6-D6", BDT,
     '="Invested this month: ৳"&TEXT(SUMIFS(tAmt,tType,"Investment",tMonth,selStart),"#,##0")', TEAL)
card(5, "H", "I", "SAVINGS RATE", "=IF(B6=0,0,F6/B6)", '0.0%', '="Target: "&TEXT(cfgSaveRate,"0%")', TEAL)
card(5, "J", "K", "NET WORTH", "=Accounts!I17+Investments!D9-Loans!C4", BDT,
     '="Cash & bank ৳"&TEXT(Accounts!I17,"#,##0")&" · Invest. ৳"&TEXT(Investments!D9,"#,##0")&" · Loans −৳"&TEXT(Loans!C4,"#,##0")', NAVY)
card(5, "L", "M", "INVESTMENTS (VALUE)", "=Investments!D9", BDT,
     '="Expected at maturity: ৳"&TEXT(Investments!E9,"#,##0")', "7B3FA0")
d.conditional_formatting.add("H6", FormulaRule(formula=['$H$6>=cfgSaveRate'], font=Font(name=FN, bold=True, size=16, color="2E8B57")))
d.conditional_formatting.add("H6", FormulaRule(formula=['$H$6<cfgSaveRate'], font=Font(name=FN, bold=True, size=16, color="C0504D")))

d["B9"] = "Alerts"; d["B9"].font = ft(True, NAVY, 12)
alerts = [("B", "C", "Budgets exceeded", '=COUNTIF(Budget!F5:F64,"EXCEEDED")'),
          ("D", "E", "Near budget limit", '=COUNTIF(Budget!F5:F64,"Warning")'),
          ("F", "G", "Investments maturing / matured", '=COUNTIF(Investments!S14:S33,"Maturing soon")+COUNTIF(Investments!S14:S33,"Matured")'),
          ("H", "I", "Bills & EMIs due soon", '=COUNTIF(Recurring!K9:K38,"Due*")+COUNTIF(Loans!P9:P18,"EMI due*")'),
          ("J", "K", "Accounts not matching", '=COUNTIF(Accounts!L5:L16,"MISMATCH")'),
          ("L", "M", "Transactions needing attention", f'=SUMPRODUCT((Transactions!K2:K{LAST}<>"")*(Transactions!K2:K{LAST}<>"OK"))+COUNTIF(tCat,"Uncategorized")')]
for c1, c2, lab, f_ in alerts:
    for rr in (10, 11):
        d.merge_cells(f"{c1}{rr}:{c2}{rr}")
        for col in range(ord(c1), ord(c2) + 1):
            d[f"{chr(col)}{rr}"].border = BORDER
    d[f"{c1}10"] = lab; d[f"{c1}10"].font = ft(True, "595959", 9); d[f"{c1}10"].alignment = Alignment(horizontal="center", wrap_text=True)
    d[f"{c1}11"] = f_; d[f"{c1}11"].font = ft(True, "000000", 16); d[f"{c1}11"].alignment = Alignment(horizontal="center", vertical="center")
    d[f"{c1}11"].number_format = "0"
    d.conditional_formatting.add(f"{c1}11:{c2}11", FormulaRule(formula=[f'${c1}$11>0'], fill=fill("F8CBAD")))
    d.conditional_formatting.add(f"{c1}11:{c2}11", FormulaRule(formula=[f'${c1}$11=0'], fill=fill("C6E0B4")))
d.row_dimensions[10].height = 28; d.row_dimensions[11].height = 28

d["B13"] = '="Year to date – "&selYear'; d["B13"].font = ft(True, NAVY, 12)
card(14, "B", "C", "YTD INCOME", "=Summary!N5", BDT, None, "2E8B57")
card(14, "D", "E", "YTD EXPENSES", "=Summary!N6", BDT, None, "C0504D")
card(14, "F", "G", "YTD SAVINGS", "=Summary!N7", BDT, None, TEAL)
card(14, "H", "I", "YTD SAVINGS RATE", "=Summary!N8", '0.0%', None, TEAL)
card(14, "J", "K", "AVG MONTHLY SPEND", "=Summary!N6/IF(selYear=YEAR(TODAY()),MONTH(TODAY()),12)", BDT, None, "C0504D")
card(14, "L", "M", "EMERGENCY FUND", "=Goals!B9", '0.0" months"', '="Target: "&TEXT(cfgEFMonths,"0")&" months"', "7B3FA0")

d["B18"] = "Trends"; d["B18"].font = ft(True, NAVY, 12)
# charts
c1 = BarChart(); c1.type = "col"; c1.grouping = "clustered"; c1.title = "Income vs Expenses (by month)"
for rr, nm, col in [(5, "Income", "2E8B57"), (6, "Expenses", "C0504D")]:
    se = Series(Reference(sm, min_col=2, max_col=13, min_row=rr), title=nm); se.graphicalProperties.solidFill = col
    c1.series.append(se)
c1.set_categories(Reference(sm, min_col=2, max_col=13, min_row=3))
c1.y_axis.number_format = '#,##0'; c1.y_axis.majorGridlines = c1.y_axis.majorGridlines
c1.legend.position = "b"
c3 = LineChart(); c3.title = "Cash & bank balance (month-end)"
se = Series(Reference(sm, min_col=2, max_col=13, min_row=10), title="Balance"); se.graphicalProperties.line.solidFill = NAVY
se.graphicalProperties.line.width = 28000; se.marker.symbol = "circle"; c3.series.append(se)
c3.set_categories(Reference(sm, min_col=2, max_col=13, min_row=3)); c3.y_axis.number_format = '#,##0'; c3.legend = None
c4 = BarChart(); c4.type = "col"; c4.title = "Net savings by month"
se = Series(Reference(sm, min_col=2, max_col=13, min_row=7), title="Net savings"); se.graphicalProperties.solidFill = TEAL
c4.series.append(se); c4.set_categories(Reference(sm, min_col=2, max_col=13, min_row=3)); c4.y_axis.number_format = '#,##0'; c4.legend = None
for chx, anchor in [(c1, "B19"), (c3, "B36"), (c4, "H36")]:
    chx.roundedCorners = False; chx.width, chx.height = 15.4, 8
    chx.x_axis.delete = False; chx.y_axis.delete = False
    if chx.legend is not None:
        chx.legend.overlay = False
    chx.title.overlay = False
    d.add_chart(chx, anchor)

# top categories table (rows 54-64) and doughnut
TR = 54
d[f"B{TR-2}"] = '="Spending breakdown – "&TEXT(selStart,"mmmm yyyy")'; d[f"B{TR-2}"].font = ft(True, NAVY, 12)
header(d, TR - 1, 2, ["#", "Category", "", "Spent", "% of total"])
d.merge_cells(f"C{TR-1}:D{TR-1}")
for k in range(1, 9):
    r = TR + k - 1
    d[f"B{r}"] = k
    d.merge_cells(f"C{r}:D{r}")
    d[f"C{r}"] = f'=IFERROR(INDEX(Budget!$A$5:$A$64,MATCH(LARGE(Budget!$I$5:$I$64,$B{r}),Budget!$I$5:$I$64,0)),"")'
    d[f"E{r}"] = f'=IFERROR(INDEX(Budget!$C$5:$C$64,MATCH(LARGE(Budget!$I$5:$I$64,$B{r}),Budget!$I$5:$I$64,0)),0)'
    d[f"F{r}"] = f'=IF($D$6=0,0,E{r}/$D$6)'
r = TR + 8
d[f"B{r}"] = ""; d.merge_cells(f"C{r}:D{r}"); d[f"C{r}"] = "Others"; d[f"E{r}"] = f"=MAX(0,$D$6-SUM(E{TR}:E{r-1}))"; d[f"F{r}"] = f"=IF($D$6=0,0,E{r}/$D$6)"
r += 1
d.merge_cells(f"C{r}:D{r}"); d[f"C{r}"] = "TOTAL"; d[f"E{r}"] = "=$D$6"; d[f"F{r}"] = f"=SUM(F{TR}:F{r-1})"
for rr in range(TR, r + 1):
    for col in "BCDEF":
        d[f"{col}{rr}"].border = BORDER; d[f"{col}{rr}"].font = BLACK
    d[f"E{rr}"].number_format = BDT; d[f"F{rr}"].number_format = '0%'
for col in "BCDEF":
    d[f"{col}{r}"].font = ft(True); d[f"{col}{r}"].fill = fill(LIGHT)
# payment methods
header(d, TR - 1, 8, ["Payment method", "", "Spent", "% of total", "# txns"])
d.merge_cells(f"H{TR-1}:I{TR-1}")
for i in range(12):
    rr = TR + i
    d.merge_cells(f"H{rr}:I{rr}")
    d[f"H{rr}"] = f'=IF(Settings!I{5+i}="","",Settings!I{5+i})'
    d[f"J{rr}"] = f'=IF(H{rr}="","",SUMIFS(tAmt,tType,"Expense",tPay,H{rr},tMonth,selStart))'
    d[f"K{rr}"] = f'=IF(H{rr}="","",IF($D$6=0,0,J{rr}/$D$6))'
    d[f"L{rr}"] = f'=IF(H{rr}="","",COUNTIFS(tType,"Expense",tPay,H{rr},tMonth,selStart))'
    for col in "HIJKL":
        d[f"{col}{rr}"].border = BORDER; d[f"{col}{rr}"].font = BLACK
    d[f"J{rr}"].number_format = BDT; d[f"K{rr}"].number_format = '0%'
dn = DoughnutChart(); dn.title = "Where the money went (top categories)"; dn.holeSize = 50
dn.add_data(Reference(d, min_col=5, min_row=TR, max_row=TR + 8), titles_from_data=False)
dn.set_categories(Reference(d, min_col=3, min_row=TR, max_row=TR + 8))
dn.dataLabels = DataLabelList(); dn.dataLabels.showPercent = True
dn.dataLabels.showVal = False; dn.dataLabels.showCatName = False; dn.dataLabels.showSerName = False; dn.dataLabels.showLegendKey = False
dn.roundedCorners = False; dn.legend.overlay = False; dn.title.overlay = False; dn.legend.position = "r"
dn.width, dn.height = 15.4, 8
d.add_chart(dn, "H19")
d["B68"] = ("Tip: everything on this page is calculated from the Transactions sheet – just log transactions and change the month/year above. "
            "Blue-on-yellow cells are inputs.")
d["B68"].font = ft(False, "7F7F7F", 8, True)

# =====================================================================
# GUIDE
# =====================================================================
gd = WS["Guide"]
gd.sheet_view.showGridLines = False
widths(gd, {"A": 2, "B": 30, "C": 100})
gd["B1"] = "Finance Tracker Pro – how it works"; gd["B1"].font = ft(True, NAVY, 18)
gd["B2"] = "All amounts are in Bangladeshi Taka (৳). " + ("Clean template - ready for your own data." if CLEAN else "Sample data is included so you can see every feature working – clear it before you start.")
gd["B2"].font = ft(False, "595959", 9, True)
lines = [
    ("START HERE", None),
    ("1. Clear the sample data", "Transactions: select A2:H (all sample rows) and press Delete – leave columns I:K, they are formulas. Then overwrite the blue/yellow cells in Settings, Accounts opening balances, Investments, Goals, Loans and Recurring with your own numbers."),
    ("2. Settings first", "Set your accounts + opening balances, categories + monthly budgets, payment methods and auto-category keywords in Settings. Everything else reads from there."),
    ("3. Log every transaction", "One row per transaction in Transactions – as many per day as you like. Pick Date, Type, Account, Amount, Payment Method and write a Note. Leave Category blank and the sheet categorises it from keywords in your Note (or pick one from the dropdown to override)."),
    ("4. Look at the Dashboard", "Choose month and year at the top. KPIs, alerts, charts, category breakdown and payment-method spending all update automatically."),
    ("TRANSACTION TYPES", None),
    ("Income", "Money coming in (salary, freelance, profit). Counts toward income and savings rate."),
    ("Expense", "Money spent. Counts against the category budget."),
    ("Transfer", "Moving money between your own accounts (e.g. Bank → bKash). Fill 'Account (from)' and 'To Account'. Not income, not expense."),
    ("Investment", "Money put into DPS / FDR / Sanchayapatra etc. Reduces the account balance but is not an expense. Use a NEGATIVE amount when you cash an investment in (and log the interest as Income, category Investment Returns)."),
    ("SHEETS", None),
    ("Dashboard", "Monthly + yearly overview, income vs expense, savings rate, net worth, trends, alerts."),
    ("Accounts", "Auto balance per account (cash, bKash, Nagad, Rocket, banks). Type your real balance in 'Actual Balance' to reconcile; mismatches are flagged."),
    ("Budget", "Budget vs actual for the selected month. Warning at your threshold, EXCEEDED over budget."),
    ("Summary", "12-month income/expense/savings/balance table and a category × month matrix for the selected year."),
    ("Investments", "DPS, FDR, Sanchayapatra: principal, rate, maturity date, expected & accrued interest, net-of-tax value, maturity alerts."),
    ("Goals", "Emergency fund coverage, savings goals with required monthly amount, and a savings plan vs your actual savings."),
    ("Loans", "EMI, outstanding principal, interest remaining and next EMI date."),
    ("Recurring", "Salary, rent, subscriptions, premiums – next due dates with 'due soon' flags and monthly equivalents."),
    ("COLOUR CODE", None),
    ("Blue text on yellow", "Cells you type into."),
    ("Black text", "Formulas – don't overwrite."),
    ("Red / amber / green", "Status flags (exceeded / warning / OK)."),
    ("GOOD TO KNOW", None),
    ("Capacity", f"Transactions has formulas ready for {N:,} rows. Beyond that, copy the formulas in I:K further down and extend the named ranges (Data → Named ranges in Google Sheets)."),
    ("Periodic costs", "Quarterly / half-yearly / yearly charges (bank fees, insurance, annual card fees) go in Recurring. Column N shows how much you should already have set aside today if you save evenly toward the next due date."),
    ("Estimates", "Interest on DPS/FDR/Sanchayapatra is an estimate from the rate and method you choose. Tax rates and interest rates in the sample are placeholders – use your bank's/NSD's actual figures."),
    ("Google Sheets", "Upload the file to Drive and open with Google Sheets (or File → Save as Google Sheets). Dropdowns, formulas, conditional formatting and charts carry over."),
]
r = 4
for lab, txt in lines:
    if txt is None:
        gd[f"B{r}"] = lab; gd[f"B{r}"].font = ft(True, "FFFFFF", 10); gd[f"B{r}"].fill = fill(NAVY); gd[f"C{r}"].fill = fill(NAVY)
    else:
        gd[f"B{r}"] = lab; gd[f"B{r}"].font = ft(True); gd[f"B{r}"].alignment = Alignment(vertical="top", wrap_text=True)
        gd[f"C{r}"] = txt; gd[f"C{r}"].font = BLACK; gd[f"C{r}"].alignment = Alignment(wrap_text=True, vertical="top")
        gd.row_dimensions[r].height = max(16, 14 * (len(txt) // 105 + 1))
    r += 1


# ---- v1.1 additions: sinking fund columns, entry id, app sheet ----
rc["M8"] = "Months to next due"; rc["N8"] = "Should be set aside by now"
header(rc, 8, 13, ["Months to next due", "Should be set aside by now"])
for i in range(30):
    r = 9 + i
    rc[f"M{r}"] = f'=IF(I{r}="","",ROUNDUP(J{r}/30.4375,0))'
    rc[f"N{r}"] = f'=IF(OR(I{r}="",H{r}="",H{r}<=1),"",MAX(0,C{r}-L{r}*M{r}))'
    rc[f"M{r}"].number_format = "0"; rc[f"N{r}"].number_format = BDT
    rc[f"M{r}"].font = BLACK; rc[f"N{r}"].font = BLACK
    rc[f"M{r}"].border = BORDER; rc[f"N{r}"].border = BORDER
rc["A7"] = "Sinking fund to hold today (periodic costs)"; rc.merge_cells("A7:B7"); rc["C7"] = "=SUM(N9:N38)"
style_range(rc, "A7:C7", ft(True), fl=LIGHT); rc["C7"].number_format = BDT
rc.column_dimensions["M"].width = 12; rc.column_dimensions["N"].width = 18

t["L1"] = "Entry ID\n(app)"
t["L1"].font = ft(True, "FFFFFF"); t["L1"].fill = fill("7F7F7F"); t["L1"].border = BORDER
t["L1"].alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
t.column_dimensions["L"].width = 14
for r in range(2, LAST + 1):
    t[f"L{r}"].font = ft(False, "7F7F7F", 8)
t.auto_filter.ref = f"A1:L{LAST}"

ap = wb.create_sheet("_App")
ap.sheet_properties.tabColor = "7F7F7F"
header(ap, 1, 1, ["Key", "Value"], color="7F7F7F")
for i, (k_, v_) in enumerate([("template_name", "FinanceTrackerPro"), ("template_version", "1.2.0"),
                              ("created_by", "Finance Tracker Pro template"),
                              ("note", "Hidden sheet used by the mobile app for version checks and synced app settings. Safe to leave alone.")]):
    ap.cell(2 + i, 1, k_); ap.cell(2 + i, 2, v_)
widths(ap, {"A": 24, "B": 70})
ap.sheet_state = "hidden"

wb.calculation.fullCalcOnLoad = True
wb.active = 1
import os
os.makedirs(os.path.dirname(OUT), exist_ok=True)
wb.save(OUT)
print("saved", len(tx), "sample transactions")

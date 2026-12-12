import { createBrowserRouter } from 'react-router'
import { RequireAuth } from './auth/RequireAuth'
import { LoginPage } from './auth/LoginPage'
import { TotpEnroll } from './auth/TotpEnroll'
import { TotpVerify } from './auth/TotpVerify'
import { AppShell } from './layout/AppShell'
import { Placeholder } from './pages/Placeholder'
import { MorePage } from './pages/MorePage'
import { SettingsPage } from './settings/SettingsPage'
import { PayeesPage } from './payees/PayeesPage'
import { CardsPage } from './cards/CardsPage'
import { CategoriesPage } from './categories/CategoriesPage'
import { RulesPage } from './rules/RulesPage'
import { MembersPage } from './members/MembersPage'
import { Navigate } from 'react-router'
import { BillsPage } from './bills/BillsPage'
import { BillForm } from './bills/BillForm'
import { ChequesPage } from './cheques/ChequesPage'
import { ChequeForm } from './cheques/ChequeForm'
import { CashAllocationForm } from './cash/CashAllocationForm'
import { ManualEntryForm } from './transactions/ManualEntryForm'
import { TransactionsPage } from './transactions/TransactionsPage'
import { ImportIzvodPage } from './import-izvod/ImportIzvodPage'
import { ReconcileList } from './bills/ReconcileList'
import { DashboardPage } from './dashboard/DashboardPage'
import { TrashPage } from './trash/TrashPage'
import { ImportExcelPage } from './import-excel/ImportExcelPage'

export const router = createBrowserRouter([
  { path: '/prijava', element: <LoginPage /> },
  { path: '/prijava/dvostepena', element: <TotpEnroll /> },
  { path: '/prijava/kod', element: <TotpVerify /> },
  {
    element: <RequireAuth />,
    children: [{
      element: <AppShell />,
      children: [
        { path: '/', element: <DashboardPage /> },
        { path: '/vise', element: <MorePage /> },
        { path: '/racuni', element: <BillsPage /> },
        { path: '/racuni/novi', element: <BillForm /> },
        { path: '/racuni/uskladjivanje', element: <ReconcileList /> },
        { path: '/uvoz', element: <ImportIzvodPage /> },
        { path: '/uvoz/excel', element: <ImportExcelPage /> },
        { path: '/obrisano', element: <TrashPage /> },
        { path: '/racuni/:id', element: <BillForm /> },
        { path: '/cekovi', element: <ChequesPage /> },
        { path: '/cekovi/novi', element: <ChequeForm /> },
        { path: '/gotovina/nova', element: <CashAllocationForm /> },
        { path: '/transakcije', element: <TransactionsPage /> },
        { path: '/transakcije/nova', element: <ManualEntryForm mode="kartica" /> },
        { path: '/prihod/novi', element: <ManualEntryForm mode="prihod" /> },
        {
          path: '/podesavanja', element: <SettingsPage />,
          children: [
            { index: true, element: <Navigate to="primaoci" replace /> },
            { path: 'primaoci', element: <PayeesPage /> },
            { path: 'kartice', element: <CardsPage /> },
            { path: 'kategorije', element: <CategoriesPage /> },
            { path: 'pravila', element: <RulesPage /> },
            { path: 'clanovi', element: <MembersPage /> },
          ],
        },
        { path: '*', element: <Placeholder title="Stranica" /> },
      ],
    }],
  },
])

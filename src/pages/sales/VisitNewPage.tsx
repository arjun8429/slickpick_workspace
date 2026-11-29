import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import imageCompression from 'browser-image-compression'
import { useAuth } from '../../auth/useAuth'
import { AppIcon } from '../../components/AppShell'
import { Button } from '../../components/Button'
import { DropdownField, FieldLabel as Label, LookupField, visitControlClass as fieldClass } from '../../components/VisitDropdown'
import { VisitLocationDialog } from '../../components/VisitLocationDialog'
import { useCurrentPosition, type PositionFailure, type PositionResult } from '../../hooks/useCurrentPosition'
import { formatISTDate, formatISTTime } from '../../lib/dateTime'
import { isVisitSchemaMissing, refreshVisitLists, removeUnusedVisitPhoto, visitLogQuery, visitOutletsQuery, visitPhotoBucket, visitPhotoQuery, visitPlacesQuery } from '../../lib/salesVisits'
import { supabase, type SalesVisitLogRow, type SalesVisitOutlet } from '../../lib/supabaseClient'
import { emptyVisitDraft, loadVisitDraft, storeVisitDraft, visitFieldLimits, type VisitDraft } from '../../lib/visitDraft'
import { looseMakhanaOption, makhanaSellingOptions, monthlySalesOptions, noOrderReasons, packetSizeOptions, shopCategories, visitOutcomeRules, visitOutcomes, visitTypes } from '../../lib/visitFields'

const backLinkClass = 'hidden min-h-11 items-center text-sm font-bold text-brand lg:inline-flex'
const freshLocationOptions: PositionOptions = { maximumAge: 0, timeout: 10000 }
type VisitPhoto = { id: string; file: File; preview: string }
type VisitPlace = Pick<SalesVisitOutlet, 'town_city' | 'district' | 'market_locality'>
type VisitLocation = { coords: PositionResult; reason: null } | { coords: null; reason: string }

export function VisitNewPage() {
  const { state } = useAuth()
  if (state.status !== 'active') return null
  return <VisitForm key={state.profile.id} userId={state.profile.id} />
}

export function VisitEditPage() {
  const { id } = useParams()
  const { state } = useAuth()
  const userId = state.status === 'active' ? state.profile.id : null
  const visit = useQuery(visitLogQuery(userId, id))
  if (!userId) return null
  if (visit.data) return <VisitForm key={`${userId}:${visit.data.id}`} userId={userId} visit={visit.data} />

  return (
    <main className="mx-auto max-w-3xl px-4 py-5 sm:px-6 lg:py-8">
      <Link to="/sales/visits" className={backLinkClass}>← Back to visits</Link>
      {visit.isPending ? <p role="status" className="text-sm text-muted">Loading visit…</p> : (
        <div role="alert" className="rounded-2xl border border-border bg-white p-5">
          <p>{visit.isError ? 'Could not load this visit.' : 'Visit not found.'}</p>
          {visit.isError && <Button className="mt-3" onClick={() => void visit.refetch()}>Try again</Button>}
        </div>
      )}
    </main>
  )
}

function draftFromVisit(visit: SalesVisitLogRow): VisitDraft {
  return {
    ...emptyVisitDraft(visit.id),
    outletId: visit.outlet_id ?? visit.id,
    visitType: visit.visit_type ?? 'New outlet',
    shopName: visit.shop_name,
    ownerContact: visit.owner_contact ?? '',
    mobile: visit.mobile ?? '',
    shopCategory: visit.shop_category ?? '',
    locality: visit.market_locality ?? visit.shop_address.slice(0, visitFieldLimits.locality),
    townCity: visit.town_city ?? '',
    district: visit.district ?? '',
    sellingMakhana: visit.selling_makhana ?? '',
    monthlySales: visit.monthly_makhana_sales ?? '',
    packetSizes: visit.interested_packet_sizes ?? [],
    looseOrderKg: visit.loose_order_kg == null ? '' : String(visit.loose_order_kg),
    outcome: visit.visit_outcome ?? '',
    noOrderReason: visit.no_order_reason ?? '',
    followUpDate: visit.follow_up_date ?? '',
    remarks: visit.remarks ?? '',
  }
}

function VisitForm({ userId, visit }: { userId: string; visit?: SalesVisitLogRow }) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [originalVisit] = useState(visit)
  const [draft, setDraft] = useState(() => visit ? draftFromVisit(visit) : loadVisitDraft(userId))
  const [keepOriginalPhoto, setKeepOriginalPhoto] = useState(true)
  const [photo, setPhoto] = useState<VisitPhoto | null>(null)
  const [photoError, setPhotoError] = useState('')
  const [formError, setFormError] = useState('')
  const [shopSearch, setShopSearch] = useState('')
  const [showLocationStatus, setShowLocationStatus] = useState(false)
  const [capturingForSave, setCapturingForSave] = useState(false)
  const [locationPrompt, setLocationPrompt] = useState<{ values: VisitDraft; failure: PositionFailure } | null>(null)
  const [noLocationReason, setNoLocationReason] = useState('')
  const position = useCurrentPosition()
  const mounted = useRef(true)
  const fileInput = useRef<HTMLInputElement>(null)
  const submitting = useRef(false)
  const savedDraft = useRef(false)
  const latestDraft = useRef(draft)

  const firstVisit = originalVisit ? originalVisit.first_outlet_visit === true : !draft.outletId
  const originalPhotoPath = originalVisit?.photo_path ?? null
  const originalPhoto = useQuery(visitPhotoQuery(userId, !photo && keepOriginalPhoto ? originalPhotoPath : null))
  const places = useQuery(visitPlacesQuery(userId))
  const shopLookup = !originalVisit && !draft.outletId && draft.visitType !== 'New outlet'
  const matches = useQuery({ ...visitOutletsQuery(userId, shopSearch), enabled: shopLookup && shopSearch.length >= 2 })
  const rules = visitOutcomeRules(draft.outcome)
  const placeOptions = useMemo(() => indexPlaces(places.data ?? [], originalVisit), [places.data, originalVisit])
  const matchedTown = placeOptions.byTown.get(placeKey(draft.townCity))
  const districts = matchedTown?.districts ?? []
  const localities = matchedTown?.localities ?? placeOptions.localities

  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  useEffect(() => {
    const timer = window.setTimeout(() => setShopSearch(draft.shopName.trim()), 250)
    return () => window.clearTimeout(timer)
  }, [draft.shopName])

  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo.preview) }, [photo])

  useEffect(() => {
    if (originalVisit) return
    latestDraft.current = draft
    const timer = window.setTimeout(() => {
      if (!savedDraft.current) storeVisitDraft(userId, draft)
    }, 250)
    return () => window.clearTimeout(timer)
  }, [draft, originalVisit, userId])

  useEffect(() => {
    if (originalVisit) return
    const persist = () => { if (!savedDraft.current) storeVisitDraft(userId, latestDraft.current) }
    window.addEventListener('pagehide', persist)
    return () => {
      window.removeEventListener('pagehide', persist)
      persist()
    }
  }, [originalVisit, userId])

  const submission = useMutation({
    networkMode: 'always',
    mutationFn: async ({ values, location }: { values: VisitDraft; location: VisitLocation | null }) => {
      if (!navigator.onLine) throw new Error('You are offline. Reconnect and try again.')
      if (!supabase) throw new Error('Could not connect to save your visit.')

      let photoPath = keepOriginalPhoto ? originalPhotoPath : null
      if (photo) {
        photoPath = `${userId}/${values.id}/${photo.id}.jpg`
        try {
          const compressed = await imageCompression(photo.file, {
            maxSizeMB: 0.5, maxWidthOrHeight: 1280, fileType: 'image/jpeg', useWebWorker: true,
          })
          if (compressed.size > 1048576) throw new Error('Photo is too large')
          const { error } = await supabase.storage.from(visitPhotoBucket).upload(photoPath, compressed, {
            contentType: 'image/jpeg', upsert: false,
          })
          if (error && !/already exists|duplicate/i.test(error.message)) throw error
        } catch {
          throw new Error('Could not upload the photo. Try taking it again.')
        }
      }

      const outcomeRules = visitOutcomeRules(values.outcome)
      const changes = {
        outlet_id: values.outletId ?? values.id,
        first_outlet_visit: firstVisit,
        visit_type: values.visitType,
        shop_name: values.shopName,
        shop_address: [values.locality, values.townCity, values.district].join(', '),
        owner_contact: values.ownerContact,
        mobile: values.mobile || null,
        shop_category: values.shopCategory || null,
        market_locality: values.locality,
        town_city: values.townCity,
        district: values.district,
        selling_makhana: values.sellingMakhana || null,
        monthly_makhana_sales: values.monthlySales || null,
        visit_outcome: values.outcome || null,
        interested_packet_sizes: outcomeRules.packetSizes ? values.packetSizes : [],
        loose_order_kg: outcomeRules.packetSizes && values.packetSizes.includes(looseMakhanaOption)
          ? parseLooseQuantity(values.looseOrderKg) : null,
        no_order_reason: outcomeRules.noOrderReason ? values.noOrderReason || null : null,
        follow_up_date: outcomeRules.followUpDate ? values.followUpDate || null : null,
        remarks: values.remarks || null,
        photo_path: photoPath,
      }

      if (originalVisit) {
        // Keep unrelated fields intact when another client updates the same visit.
        const edits = Object.fromEntries(Object.entries(changes).filter(([field, value]) => {
          const previous = originalVisit[field as keyof typeof changes]
          if (Array.isArray(previous) && Array.isArray(value)) {
            return previous.length !== value.length || previous.some((entry, index) => entry !== value[index])
          }
          return (value ?? null) !== (previous ?? null)
        })) as Partial<typeof changes>
        if (Object.keys(edits).length === 0) return { updatedVisit: null, photoCleaned: true }

        const query = supabase.from('sales_visit_logs').update(edits).eq('id', values.id).eq('user_id', userId)
        const expectedPhoto = originalPhotoPath ? query.eq('photo_path', originalPhotoPath) : query.is('photo_path', null)
        const { data, error } = await expectedPhoto.select('*').maybeSingle()
        if (error || !data) {
          if (photo) await removeUnusedVisitPhoto(supabase, photoPath)
          if (error) throw visitSaveError(error, true)
          throw new Error('No changes were saved. The visit may have changed or been removed, or your account may lack edit access. Your entries are still here.')
        }
        const photoCleaned = originalPhotoPath === photoPath || await removeUnusedVisitPhoto(supabase, originalPhotoPath)
        return { updatedVisit: data, photoCleaned }
      }

      const { loose_order_kg, ...newVisitFields } = changes
      const { error } = await supabase.from('sales_visit_logs').upsert({
        id: values.id, ...newVisitFields,
        ...(loose_order_kg !== null ? { loose_order_kg } : {}),
        gps_lat: location?.coords?.latitude ?? null,
        gps_lng: location?.coords?.longitude ?? null,
        gps_accuracy_m: location?.coords?.accuracy ?? null,
        ...(location?.reason ? { no_location_reason: location.reason } : {}),
      }, { onConflict: 'user_id,id', ignoreDuplicates: true })
      if (error) {
        if (photo && (error.code === 'PGRST204' || error.code === '23514' || error.code === '42501')) {
          await removeUnusedVisitPhoto(supabase, photoPath)
        }
        throw visitSaveError(error)
      }
      return { updatedVisit: null, photoCleaned: true }
    },
    onSuccess: async ({ updatedVisit }) => {
      if (updatedVisit) {
        const { queryKey } = visitLogQuery(userId, updatedVisit.id)
        await queryClient.cancelQueries({ queryKey })
        queryClient.setQueryData(queryKey, updatedVisit)
      } else if (!originalVisit) {
        savedDraft.current = true
        storeVisitDraft(userId, null)
      }
      await refreshVisitLists(queryClient)
    },
    onSettled: () => { submitting.current = false },
  })

  function update(patch: Partial<VisitDraft> | ((current: VisitDraft) => Partial<VisitDraft>)) {
    setDraft((current) => ({ ...current, ...(typeof patch === 'function' ? patch(current) : patch) }))
    setFormError('')
    submission.reset()
  }

  function chooseShop(shop: SalesVisitOutlet) {
    setPhoto(null)
    setPhotoError('')
    if (fileInput.current) fileInput.current.value = ''
    update({
      outletId: shop.outlet_id, shopName: shop.shop_name, ownerContact: shop.owner_contact ?? '',
      mobile: shop.mobile ?? '', shopCategory: shop.shop_category ?? '',
      locality: shop.market_locality?.slice(0, visitFieldLimits.locality) ?? '',
      townCity: shop.town_city ?? '', district: shop.district ?? '',
    })
  }

  function changeTown(townCity: string) {
    update((current) => ({ townCity, ...(placeKey(townCity) !== placeKey(current.townCity) ? { district: '' } : {}) }))
  }

  function choosePhoto(file?: File) {
    if (!file) return
    setPhotoError('')
    submission.reset()
    if (!file.type.startsWith('image/')) {
      setPhotoError('Choose a camera photo or image.')
      if (fileInput.current) fileInput.current.value = ''
      return
    }
    setPhoto({ id: crypto.randomUUID(), file, preview: URL.createObjectURL(file) })
  }

  function removePhoto() {
    setPhoto(null)
    setPhotoError('')
    submission.reset()
    if (fileInput.current) fileInput.current.value = ''
  }

  function toggleSize(size: VisitDraft['packetSizes'][number]) {
    update(({ packetSizes }) => {
      if (packetSizes.includes(size)) return {
        packetSizes: packetSizes.filter((value) => value !== size),
        ...(size === looseMakhanaOption ? { looseOrderKg: '' } : {}),
      }
      if (size === 'Not decided') return { packetSizes: [size], looseOrderKg: '' }
      return { packetSizes: [...packetSizes.filter((value) => value !== 'Not decided'), size] }
    })
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting.current || position.status === 'getting' || locationPrompt) return
    const values = {
      ...draft, shopName: draft.shopName.trim(), ownerContact: draft.ownerContact.trim(), mobile: draft.mobile.trim(),
      locality: draft.locality.trim(), townCity: matchedTown?.name ?? draft.townCity.trim(),
      district: districts.find((district) => placeKey(district) === placeKey(draft.district)) ?? draft.district.trim(),
      remarks: draft.remarks.trim(),
    }
    const validation = validateVisit(values, districts)
    if (validation) {
      setFormError(validation.message)
      document.getElementById(validation.id)?.focus()
      return
    }
    if (!navigator.onLine) {
      setFormError('You are offline. Reconnect and try again.')
      return
    }
    if (originalVisit && !window.confirm(`Save changes to the visit for ${values.shopName}?`)) return
    setFormError('')
    submission.reset()
    if (originalVisit) save(values, null)
    else void captureAndSave(values)
  }

  async function captureAndSave(values: VisitDraft) {
    if (submitting.current) return
    submitting.current = true
    setLocationPrompt(null)
    setCapturingForSave(true)
    let coords: PositionResult
    try {
      coords = await position.request(freshLocationOptions)
    } catch (failure) {
      if (mounted.current) {
        submitting.current = false
        setCapturingForSave(false)
        setLocationPrompt({ values, failure: asPositionFailure(failure) })
      }
      return
    }
    if (!mounted.current) return
    setCapturingForSave(false)
    save(values, { coords, reason: null })
  }

  function save(values: VisitDraft, location: VisitLocation | null) {
    submitting.current = true
    submission.mutate({ values, location }, {
      onSuccess: ({ photoCleaned }) => {
        void navigate('/sales/visits', {
          replace: true, state: { visitSaved: !originalVisit, visitUpdated: Boolean(originalVisit), photoCleanupFailed: !photoCleaned },
        })
      },
    })
  }

  function checkLocation() {
    if (originalVisit) {
      setShowLocationStatus((visible) => !visible)
      return
    }
    setShowLocationStatus(true)
    if (position.status !== 'getting' && !submitting.current) {
      void position.request(freshLocationOptions).catch(() => {})
    }
  }

  function cancelLocationPrompt() {
    setLocationPrompt(null)
    setNoLocationReason('')
  }

  const showingPhoto = photo?.preview ?? originalPhoto.data
  const saving = submission.isPending || capturingForSave
  const locationStatus = originalVisit
    ? originalVisit.gps_lat != null ? 'GPS was recorded for this visit.'
      : originalVisit.no_location_reason ? `Saved without location. Reason: ${originalVisit.no_location_reason}` : 'GPS was unavailable for this visit.'
    : position.status === 'getting' ? 'Checking GPS…'
      : position.failure ? locationFailureText(position.failure)
        : 'GPS is available. Your location will be captured when you submit.'

  return (
    <main className="px-4 py-5 sm:px-6 lg:px-8 lg:py-8">
      <div className="mx-auto max-w-3xl">
        <Link to="/sales/visits" className={backLinkClass}>← Back to visits</Link>
        <header className="mb-5 mt-2">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <span className="hidden size-12 shrink-0 place-items-center rounded-2xl bg-brand/10 text-brand min-[380px]:grid"><AppIcon name="visits" className="size-6" /></span>
              <h1 className="text-3xl font-extrabold tracking-tight">{originalVisit ? 'Edit visit' : 'New visit'}</h1>
            </div>
            <button type="button" onClick={checkLocation} disabled={saving || position.status === 'getting'}
              aria-label={originalVisit ? 'Show saved shop location' : 'Check shop location'}
              className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border border-border bg-white px-3 text-sm font-bold text-brand hover:bg-brand/5 disabled:opacity-60">
              <AppIcon name="location" className="size-4" /> <span>Location</span>
            </button>
          </div>
          {showLocationStatus && <p className="mt-2 break-words rounded-xl bg-brand/5 p-3 text-sm text-muted" role="status">{locationStatus}</p>}
        </header>

        <form className="space-y-4" onSubmit={submit} noValidate aria-busy={saving}>
          <FormSection title="Shop details" disabled={saving}>
            <DropdownField label="Visit type" id="visit-type" value={draft.visitType} options={visitTypes} required onChange={(visitType) => {
              if (visitType) update({ visitType, ...(!originalVisit && visitType === 'New outlet' ? { outletId: null } : {}) })
            }} />
            <LookupField label="Shop name" id="visit-shopName" value={draft.shopName} maxLength={visitFieldLimits.shopName}
              placeholder={shopLookup ? 'Search or enter a shop name' : 'Enter shop name'}
              matches={shopLookup && shopSearch === draft.shopName.trim() ? (matches.data ?? []).map((shop) => ({
                key: shop.outlet_id, label: shop.shop_name,
                detail: [shop.market_locality, shop.town_city, shop.district].filter(Boolean).join(', '),
                choose: () => chooseShop(shop),
              })) : []}
              onChange={(shopName) => update({ shopName, ...(!originalVisit ? { outletId: null } : {}) })} />
            {!originalVisit && draft.outletId && <p className="-mt-2 text-xs font-semibold text-brand">Linked to a saved shop</p>}
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField label="Owner/contact person" id="visit-ownerContact" value={draft.ownerContact} maxLength={visitFieldLimits.ownerContact}
                onChange={(ownerContact) => update({ ownerContact })} required />
              <TextField label="Mobile number" id="visit-mobile" value={draft.mobile} maxLength={10} phone
                onChange={(mobile) => update({ mobile: mobile.replace(/\D/g, '').slice(0, 10) })} />
            </div>
            <DropdownField label="Shop category" id="visit-shopCategory" value={draft.shopCategory} options={shopCategories} required
              onChange={(shopCategory) => update({ shopCategory })} />
            <LookupField label="Market/Locality" id="visit-locality" value={draft.locality} maxLength={visitFieldLimits.locality}
              placeholder="Search or enter a locality" onChange={(locality) => update({ locality })}
              matches={nameMatches(localities, draft.locality, (locality) => update({ locality }))} />
            <div className="grid gap-4 sm:grid-cols-2">
              <LookupField label="Town/City" id="visit-townCity" value={draft.townCity} maxLength={visitFieldLimits.townCity}
                placeholder="Search or enter a town or city" onChange={changeTown}
                matches={nameMatches(placeOptions.towns, draft.townCity, changeTown)} />
              <LookupField label="District" id="visit-district" value={draft.district} maxLength={visitFieldLimits.district}
                disabled={!draft.townCity.trim()}
                placeholder={!draft.townCity.trim() ? 'Choose town or city first' : districts.length > 0 ? 'Search districts' : 'Enter district name'}
                emptyMessage={districts.length ? 'No matching saved districts for this town or city.' : undefined}
                onChange={(district) => update({ district })}
                matches={nameMatches(districts, draft.district, (district) => update({ district }))} />
            </div>
          </FormSection>

          <FormSection title="Makhana sales" disabled={saving}>
            <div className="grid gap-4 sm:grid-cols-2">
              <DropdownField label="Currently selling makhana?" id="visit-sellingMakhana" value={draft.sellingMakhana} options={makhanaSellingOptions}
                required onChange={(sellingMakhana) => update({ sellingMakhana })} />
              <DropdownField label="Estimated monthly makhana sales" id="visit-monthly-sales" value={draft.monthlySales} options={monthlySalesOptions}
                onChange={(monthlySales) => update({ monthlySales })} />
            </div>
          </FormSection>

          <FormSection title="Visit result" disabled={saving}>
            <DropdownField label="Visit outcome" id="visit-outcome" value={draft.outcome} options={visitOutcomes} required
              onChange={(outcome) => update({ outcome })} />
            {rules.packetSizes && (
              <fieldset className="min-w-0">
                <legend className="mb-2 text-sm font-bold">Interested packet sizes <span className="text-brand" aria-hidden="true">*</span></legend>
                <div className="flex flex-wrap gap-2">
                  {packetSizeOptions.map((size, index) => (
                    <button id={index === 0 ? 'visit-packet-sizes' : undefined} key={size} type="button" aria-pressed={draft.packetSizes.includes(size)}
                      onClick={() => toggleSize(size)} className={`min-h-11 rounded-xl border px-3 text-sm font-bold ${draft.packetSizes.includes(size) ? 'border-brand bg-brand text-white' : 'border-border bg-white text-brand hover:bg-brand/5'}`}>
                      {size}
                    </button>
                  ))}
                </div>
                {draft.packetSizes.includes(looseMakhanaOption) && (
                  <div className="mt-3 max-w-52">
                    <Label htmlFor="visit-loose-kg" required>Loose raw order (kg)</Label>
                    <input id="visit-loose-kg" className={fieldClass} type="text" inputMode="decimal" maxLength={16}
                      required placeholder="e.g. 2.5" value={draft.looseOrderKg}
                      onChange={(event) => update({ looseOrderKg: event.target.value })} />
                  </div>
                )}
              </fieldset>
            )}
            {rules.noOrderReason && <DropdownField label="Reason for no order" id="visit-no-order" value={draft.noOrderReason}
              options={noOrderReasons} required onChange={(noOrderReason) => update({ noOrderReason })} />}
            {rules.followUpDate && (
              <div>
                <Label htmlFor="visit-follow-up" required>Next follow-up date</Label>
                <input id="visit-follow-up" type="date" required value={draft.followUpDate}
                  className={`${fieldClass} sm:max-w-64`} onChange={(event) => update({ followUpDate: event.target.value })} />
              </div>
            )}
            <div>
              <Label htmlFor="visit-remarks" optional>Remarks/Feedback</Label>
              <textarea id="visit-remarks" className={`${fieldClass} resize-y`} value={draft.remarks} maxLength={visitFieldLimits.remarks}
                rows={3} onChange={(event) => update({ remarks: event.target.value })} />
            </div>
            <p className="text-sm text-muted">{originalVisit
              ? `Visit recorded ${formatISTDate(originalVisit.visited_at)} · ${formatISTTime(originalVisit.visited_at)} IST`
              : 'Visit date and time are recorded automatically when you save.'}</p>
          </FormSection>

          {(firstVisit || originalPhotoPath) && (
            <FormSection title="Shop photo (optional)" disabled={saving}>
              {firstVisit && (
                <label className="flex min-h-12 w-fit cursor-pointer items-center rounded-xl bg-brand/10 px-4 text-sm font-bold text-brand focus-within:ring-2 focus-within:ring-brand">
                  <span>Take or add photo</span>
                  <input ref={fileInput} id="visit-photo" className="sr-only" type="file" accept="image/*" capture="environment"
                    onChange={(event) => choosePhoto(event.currentTarget.files?.[0])} />
                </label>
              )}
              {photoError && <p className="text-sm font-semibold text-red-800" role="alert">{photoError}</p>}
              {(photo || originalPhotoPath) && (
                <div className="flex flex-wrap items-center gap-3">
                  {showingPhoto && <img src={showingPhoto} alt="Shop photo" className="size-16 shrink-0 rounded-lg object-cover" />}
                  {!showingPhoto && <p className="text-sm text-muted">{keepOriginalPhoto ? 'Photo attached' : 'Photo will be removed when you save.'}</p>}
                  <button type="button" className="min-h-11 text-sm font-bold text-brand" onClick={() => {
                    if (photo) removePhoto()
                    else {
                      setKeepOriginalPhoto(!keepOriginalPhoto)
                      submission.reset()
                    }
                  }}>{photo ? 'Remove selected photo' : keepOriginalPhoto ? 'Remove photo' : 'Keep photo'}</button>
                </div>
              )}
            </FormSection>
          )}

          {(formError || submission.error) && (
            <p className="rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-800" role="alert">{formError || submission.error?.message}</p>
          )}
          <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
            <Link to="/sales/visits" className="order-2 inline-flex min-h-12 items-center justify-center rounded-xl px-4 text-sm font-bold text-brand hover:bg-brand/5 sm:order-1">Cancel</Link>
            <Button type="submit" className="order-1 sm:order-2 sm:min-w-36" disabled={saving || position.status === 'getting'}>
              {capturingForSave ? 'Getting location…' : submission.isPending ? 'Saving visit…' : originalVisit ? 'Save changes' : 'Submit visit'}
            </Button>
          </div>
        </form>
        {locationPrompt && (
          <VisitLocationDialog message={locationFailureText(locationPrompt.failure)} reason={noLocationReason} onChange={setNoLocationReason}
            onCancel={cancelLocationPrompt} onRetry={() => { void captureAndSave(locationPrompt.values) }}
            onContinue={(reason) => {
              if (submitting.current) return
              setLocationPrompt(null)
              save(locationPrompt.values, { coords: null, reason })
            }} />
        )}
      </div>
    </main>
  )
}

function asPositionFailure(failure: unknown): PositionFailure {
  return failure === 'permission-denied' || failure === 'timeout' || failure === 'unsupported' ? failure : 'unavailable'
}

function locationFailureText(failure: PositionFailure) {
  switch (failure) {
    case 'permission-denied': return 'Location permission was denied. Allow location for Slick Pick in your browser settings to retry.'
    case 'timeout': return 'GPS took too long to respond. You can try again.'
    case 'unsupported': return 'This browser could not access GPS.'
    case 'unavailable': return 'GPS could not find your location. Check that location services are on and try again.'
  }
}

function validateVisit(values: VisitDraft, districts: string[]) {
  const required = [
    ['shopName', 'Enter the shop name.'], ['ownerContact', 'Enter the owner or contact person.'],
    ['shopCategory', 'Choose a shop category.'], ['locality', 'Enter the market or locality.'],
    ['townCity', 'Enter the town or city.'], ['district', 'Enter or choose a district.'],
    ['sellingMakhana', 'Choose whether the shop is currently selling makhana.'], ['outcome', 'Choose a visit outcome.'],
  ] as const
  for (const [field, message] of required) {
    if (!values[field]) return { id: `visit-${field}`, message }
  }
  if (values.mobile && !/^\d{10}$/.test(values.mobile)) return { id: 'visit-mobile', message: 'Enter a 10-digit mobile number.' }
  if (districts.length && !districts.some((district) => placeKey(district) === placeKey(values.district))) {
    return { id: 'visit-district', message: 'Choose a saved district for this town or city.' }
  }
  const rules = visitOutcomeRules(values.outcome)
  if (rules.packetSizes && !values.packetSizes.length) {
    return { id: 'visit-packet-sizes', message: 'Select a pack size, Loose raw makhana, or Not decided.' }
  }
  if (rules.packetSizes && values.packetSizes.includes(looseMakhanaOption) && parseLooseQuantity(values.looseOrderKg) === null) {
    return { id: 'visit-loose-kg', message: 'Enter a loose order quantity greater than zero in kg.' }
  }
  if (rules.noOrderReason && !values.noOrderReason) return { id: 'visit-no-order', message: 'Choose a reason for no order.' }
  if (rules.followUpDate && !values.followUpDate) return { id: 'visit-follow-up', message: 'Choose the next follow-up date.' }
  return null
}

function parseLooseQuantity(value: string) {
  const decimal = value.trim().replace(',', '.')
  if (!/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(decimal)) return null
  const quantity = Number(decimal)
  return Number.isFinite(quantity) && quantity > 0 ? quantity : null
}

function visitSaveError(error: { code: string; message: string }, editing = false) {
  if (editing && error.code === '42501') {
    return new Error('Supabase denied this visit edit. Ask your admin to apply the visit edit permissions repair. Your entries are still here.')
  }
  if (error.code === 'PGRST204' || error.code === '42703') {
    if (error.message.includes('no_location_reason')) {
      return new Error('Saving without GPS requires Supabase migration 202611280006_visit_location_reason.sql. Your entries are still here.')
    }
    if (error.message.includes('loose_order_kg')) {
      return new Error('Saving loose makhana quantities requires Supabase migration 202611280005_visit_photo_and_loose_order.sql. Your entries are still here.')
    }
    return new Error('Supabase is missing a visit form field. Ask your admin to check the visit form migrations. Your entries are still here.')
  }
  if (isVisitSchemaMissing(error)) {
    return new Error('Supabase could not find the visits table. Ask your admin to check the visit setup. Your entries are still here.')
  }
  if (error.code === '42501') {
    return new Error('Supabase denied this visit submission. Ask your admin to check visit insert permissions. Your entries are still here.')
  }
  if (error.code === '23514') return new Error('Check the visit outcome, required fields, and loose order quantity before saving.')
  return new Error('Could not save the visit. Your entries are still here. Please try again.')
}

function placeKey(value: string) {
  return value.normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('en-IN')
}

function uniquePlaces(values: (string | null)[]) {
  const names = new Map<string, string>()
  for (const value of values) {
    if (!value) continue
    const key = placeKey(value)
    if (key && !names.has(key)) names.set(key, value.trim())
  }
  return [...names.values()].sort((left, right) => left.localeCompare(right, 'en-IN'))
}

function indexPlaces(places: VisitPlace[], original?: VisitPlace) {
  const rows = original ? [...places, original] : places
  const byTown = new Map<string, { name: string; districts: string[]; localities: string[] }>()
  for (const { town_city: name, district, market_locality: locality } of rows) {
    if (!name?.trim()) continue
    const key = placeKey(name)
    const town = byTown.get(key) ?? { name: name.trim(), districts: [], localities: [] }
    if (district) town.districts.push(district)
    if (locality) town.localities.push(locality)
    byTown.set(key, town)
  }
  for (const town of byTown.values()) {
    town.districts = uniquePlaces(town.districts)
    town.localities = uniquePlaces(town.localities)
  }
  return {
    byTown, towns: uniquePlaces([...byTown.values()].map((town) => town.name)),
    localities: uniquePlaces(rows.map((row) => row.market_locality)),
  }
}

function nameMatches(options: string[], value: string, choose: (value: string) => void) {
  const text = placeKey(value)
  const prefix: string[] = []
  const contains: string[] = []
  for (const option of options) {
    const key = placeKey(option)
    if (key.startsWith(text)) prefix.push(option)
    else if (key.includes(text)) contains.push(option)
  }
  return [...prefix, ...contains].slice(0, 8)
    .map((option) => ({ key: option, label: option, choose: () => choose(option) }))
}

function FormSection({ title, disabled, children }: { title: string; disabled: boolean; children: ReactNode }) {
  const heading = useId()
  return (
    <section aria-labelledby={heading} className="min-w-0 rounded-2xl border border-border bg-white p-4 shadow-card sm:p-6">
      <h2 id={heading} className="mb-4 text-lg font-extrabold tracking-tight">{title}</h2>
      <fieldset aria-labelledby={heading} disabled={disabled} className="min-w-0 space-y-4">{children}</fieldset>
    </section>
  )
}

function TextField({ label, id, value, maxLength, onChange, required, phone }: {
  label: string; id: string; value: string; maxLength: number; onChange: (value: string) => void; required?: boolean; phone?: boolean
}) {
  return (
    <div className="min-w-0">
      <Label htmlFor={id} required={required} optional={!required}>{label}</Label>
      <input id={id} value={value} className={fieldClass} maxLength={maxLength} required={required}
        type={phone ? 'tel' : 'text'} inputMode={phone ? 'numeric' : undefined} pattern={phone ? '[0-9]{10}' : undefined}
        onChange={(event) => onChange(event.target.value)} />
    </div>
  )
}

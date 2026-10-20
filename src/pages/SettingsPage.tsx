import { useEffect, useState, type FormEvent } from "react"
import {
  Copy,
  Download,
  MapPin,
  Pencil,
  Plus,
  RotateCcw,
  Store,
  X,
} from "lucide-react"
import type { Unit } from "@/types"
import { cn } from "@/lib/cn"
import { formatDate } from "@/lib/format"
import { ROLE_LABELS } from "@/lib/labels"
import {
  validateCompanyName,
  validateUnit,
  type UnitFormValues,
} from "@/services/company"
import { useWorkspace } from "@/services/store"
import { Button, IconButton } from "@/components/ui/Button"
import { Card, CardHeader, PageHeader } from "@/components/ui/Card"
import { Badge, Notice } from "@/components/ui/Feedback"
import { Field, Input, Select, Switch } from "@/components/ui/Form"
import { ConfirmDialog, Modal } from "@/components/ui/Overlay"
import { useToast } from "@/components/ui/Toast"
import {
  cancelRemoteMemberInvitation,
  createRemoteMemberInvitation,
  loadRemoteMemberInvitations,
  type RemoteMemberInvitation,
} from "@/services/remoteWorkspace"

type Section = "empresa" | "unidades" | "equipe" | "dados"

const SECTIONS: { value: Section; label: string }[] = [
  { value: "empresa", label: "Empresa" },
  { value: "unidades", label: "Unidades" },
  { value: "equipe", label: "Equipe" },
  { value: "dados", label: "Dados e acesso" },
]

function CompanySection() {
  const { company, can, updateCompanyName } = useWorkspace()
  const { notify } = useToast()
  const [name, setName] = useState(company.name)
  const [error, setError] = useState<string | null>(null)
  const canManage = can("settings:manage")

  useEffect(() => setName(company.name), [company.name])

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const validation = validateCompanyName(name)
    setError(validation)
    if (validation) return
    const result = updateCompanyName(name)
    notify(
      result.ok
        ? { title: "Nome da empresa atualizado" }
        : {
            title: "Não foi possível salvar",
            description: result.error,
            tone: "error",
          },
    )
  }

  return (
    <Card>
      <CardHeader
        title="Empresa"
        description={`Cadastrada em ${formatDate(company.createdAt)}`}
      />
      <form
        onSubmit={submit}
        noValidate
        className="flex flex-col gap-3 border-t border-stone-100 px-5 py-4 sm:flex-row sm:items-end"
      >
        <Field
          label="Nome da empresa"
          htmlFor="settings-company"
          required
          error={error ?? undefined}
          className="sm:max-w-sm sm:flex-1"
        >
          <Input
            id="settings-company"
            value={name}
            onChange={(event) => setName(event.target.value)}
            invalid={!!error}
            disabled={!canManage}
          />
        </Field>
        {canManage ? (
          <Button
            type="submit"
            variant="primary"
            disabled={name.trim() === company.name}
          >
            Salvar
          </Button>
        ) : (
          <p className="text-xs text-stone-500 sm:pb-2.5">
            Somente a pessoa responsável pode alterar.
          </p>
        )}
      </form>
    </Card>
  )
}

function UnitFormModal({
  open,
  unit,
  onClose,
}: {
  open: boolean
  unit: Unit | null
  onClose: () => void
}) {
  const { data, company, saveUnit } = useWorkspace()
  const { notify } = useToast()
  const [values, setValues] = useState<UnitFormValues>({
    name: "",
    address: "",
  })
  const [errors, setErrors] =
    useState<Partial<Record<keyof UnitFormValues, string>>>({})

  useEffect(() => {
    if (!open) return
    setValues(
      unit
        ? { name: unit.name, address: unit.address }
        : { name: "", address: "" },
    )
    setErrors({})
  }, [open, unit])

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const validation = validateUnit(
      values,
      data.units.filter((item) => item.companyId === company.id),
      unit?.id ?? null,
    )
    setErrors(validation)
    if (Object.keys(validation).length) return
    const result = saveUnit(values, unit?.id ?? null)
    if (!result.ok)
      return notify({
        title: "Não foi possível salvar",
        description: result.error,
        tone: "error",
      })
    notify({
      title: unit ? "Unidade atualizada" : "Unidade adicionada",
      description: values.name.trim(),
    })
    onClose()
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={unit ? "Editar unidade" : "Adicionar unidade"}
      size="sm"
      footer={
        <>
          <Button onClick={onClose}>Cancelar</Button>
          <Button type="submit" form="unit-form" variant="primary">
            {unit ? "Salvar" : "Adicionar unidade"}
          </Button>
        </>
      }
    >
      <form id="unit-form" onSubmit={submit} noValidate className="space-y-4">
        <Field
          label="Nome da unidade"
          htmlFor="unit-form-name"
          required
          error={errors.name}
        >
          <Input
            id="unit-form-name"
            value={values.name}
            onChange={(event) =>
              setValues({ ...values, name: event.target.value })
            }
            invalid={!!errors.name}
            placeholder="Ex.: Centro"
            autoFocus
          />
        </Field>
        <Field
          label="Endereço"
          htmlFor="unit-form-address"
          error={errors.address}
        >
          <Input
            id="unit-form-address"
            value={values.address}
            onChange={(event) =>
              setValues({ ...values, address: event.target.value })
            }
            invalid={!!errors.address}
          />
        </Field>
      </form>
    </Modal>
  )
}

function UnitsSection() {
  const {
    data,
    company,
    unit: currentUnit,
    can,
    updateUnitFeatures,
  } = useWorkspace()
  const { notify } = useToast()
  const [editing, setEditing] = useState<Unit | null>(null)
  const [open, setOpen] = useState(false)
  const canManage = can("settings:manage")
  const units = data.units.filter((item) => item.companyId === company.id)

  return (
    <Card>
      <CardHeader
        title="Unidades"
        description="Cada loja ou ponto de venda. Os pedidos são separados por unidade; os produtos valem para todas."
        action={
          canManage ? (
            <Button
              size="sm"
              icon={Plus}
              onClick={() => {
                setEditing(null)
                setOpen(true)
              }}
            >
              Adicionar unidade
            </Button>
          ) : null
        }
      />
      <ul className="divide-y divide-stone-100 border-t border-stone-100">
        {units.map((item) => (
          <li key={item.id} className="flex items-center gap-3 px-5 py-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-stone-100 text-stone-500">
              <Store size={16} aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-2 text-sm font-medium text-stone-900">
                {item.name}
                {item.id === currentUnit.id ? (
                  <Badge tone="brand">Em uso</Badge>
                ) : null}
              </span>
              <span className="flex items-center gap-1 truncate text-xs text-stone-500">
                <MapPin size={12} aria-hidden />
                {item.address || "Endereço não informado"}
              </span>
            </span>
            {canManage ? (
              <div className="flex items-center gap-3">
                <Switch
                  id={`unit-tabs-${item.id}`}
                  checked={item.usesTabs === true}
                  onChange={async (checked) => {
                    const result = await updateUnitFeatures(
                      item.id,
                      checked,
                      item.usesTables === true,
                    )
                    if (!result.ok)
                      notify({
                        title: "Não foi possível salvar",
                        description: result.error,
                        tone: "error",
                      })
                  }}
                  label={`Usar comandas em ${item.name}`}
                />
                <IconButton
                  icon={Pencil}
                  size="sm"
                  label={`Editar ${item.name}`}
                  onClick={() => {
                    setEditing(item)
                    setOpen(true)
                  }}
                />
              </div>
            ) : null}
          </li>
        ))}
      </ul>
      <UnitFormModal
        open={open}
        unit={editing}
        onClose={() => setOpen(false)}
      />
    </Card>
  )
}

function TeamSection() {
  const { data, company, isDemo, can, manageMember } = useWorkspace()
  const { notify } = useToast()
  const [drafts, setDrafts] = useState<Record<string, {
    role: "owner" | "manager" | "attendant"
    status: "active" | "suspended"
  }>>({})
  const [invitations, setInvitations] = useState<RemoteMemberInvitation[]>([])
  const [inviteEmail, setInviteEmail] = useState("")
  const [inviteRole, setInviteRole] = useState<"manager" | "attendant">(
    "attendant",
  )
  const [inviteLink, setInviteLink] = useState<string | null>(null)
  const [inviteBusy, setInviteBusy] = useState(false)
  const canManage = can("team:manage")
  const members = data.memberships.filter(
    (membership) => membership.companyId === company.id,
  )
  const canInvite =
    canManage &&
    members.some(
      (membership) =>
        membership.userId === data.currentUserId &&
        membership.role === "proprietario",
    )
  const unitName = (id: string) =>
    data.units.find((item) => item.id === id)?.name ?? "Unidade removida"

  useEffect(() => {
    if (isDemo || !canInvite) return
    loadRemoteMemberInvitations(company.id)
      .then(setInvitations)
      .catch((error: unknown) =>
        notify({
          title: "Não foi possível carregar os convites",
          description:
            error instanceof Error ? error.message : "Tente novamente.",
          tone: "error",
        }),
      )
  }, [canInvite, company.id, isDemo, notify])

  const createInvitation = async (event: FormEvent) => {
    event.preventDefault()
    setInviteBusy(true)
    try {
      const result = await createRemoteMemberInvitation({
        email: inviteEmail,
        role: inviteRole,
        unitIds: data.units
          .filter((unit) => unit.companyId === company.id)
          .map((unit) => unit.id),
      })
      setInviteLink(`${window.location.origin}/?invite=${result.token}`)
      setInviteEmail("")
      setInvitations(await loadRemoteMemberInvitations(company.id))
      notify({
        title: "Convite criado",
        description: "Copie o link para enviar.",
      })
    } catch (error) {
      notify({
        title: "Não foi possível criar o convite",
        description:
          error instanceof Error ? error.message : "Tente novamente.",
        tone: "error",
      })
    } finally {
      setInviteBusy(false)
    }
  }

  return (
    <Card>
      <CardHeader
        title="Equipe"
        description="Pessoas vinculadas a esta empresa e o que cada uma pode fazer."
      />
      <ul className="divide-y divide-stone-100 border-t border-stone-100">
        {members.map((membership) => {
          const person = data.users.find(
            (user) => user.id === membership.userId,
          )
          return (
            <li
              key={membership.id}
              className="flex flex-col gap-1 px-5 py-3 sm:flex-row sm:items-center sm:gap-4"
            >
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-stone-900">
                  {person?.name ?? "Pessoa sem perfil"}
                </span>
                <span className="block truncate text-xs text-stone-500">
                  {membership.unitIds.map(unitName).join(", ")}
                </span>
              </span>
              <div className="flex items-center gap-2">
                {canManage && !isDemo ? (
                  <>
                    <Select
                      aria-label={`Papel de ${person?.name ?? "membro"}`}
                      value={
                        drafts[membership.id]?.role ??
                        (membership.role === "proprietario"
                          ? "owner"
                          : membership.role === "gerente"
                            ? "manager"
                            : "attendant")
                      }
                      onChange={(event) =>
                        setDrafts({
                          ...drafts,
                          [membership.id]: {
                            role: event.target
                              .value as "owner" | "manager" | "attendant",
                            status: drafts[membership.id]?.status ?? "active",
                          },
                        })
                      }
                    >
                      <option value="owner">Responsável</option>
                      <option value="manager">Gerente</option>
                      <option value="attendant">Atendente</option>
                    </Select>
                    <Select
                      aria-label={`Status de ${person?.name ?? "membro"}`}
                      value={drafts[membership.id]?.status ?? "active"}
                      onChange={(event) =>
                        setDrafts({
                          ...drafts,
                          [membership.id]: {
                            role:
                              drafts[membership.id]?.role ??
                              (membership.role === "proprietario"
                                ? "owner"
                                : membership.role === "gerente"
                                  ? "manager"
                                  : "attendant"),
                            status: event.target
                              .value as "active" | "suspended",
                          },
                        })
                      }
                    >
                      <option value="active">Ativo</option>
                      <option value="suspended">Suspenso</option>
                    </Select>
                    <Button
                      size="sm"
                      onClick={async () => {
                        const draft = drafts[membership.id]
                        const result = await manageMember(
                          membership.id,
                          draft?.role ??
                            (membership.role === "proprietario"
                              ? "owner"
                              : membership.role === "gerente"
                                ? "manager"
                                : "attendant"),
                          draft?.status ?? "active",
                          membership.title,
                        )
                        notify(
                          result.ok
                            ? { title: "Membro atualizado" }
                            : {
                                title: "Não foi possível atualizar o membro",
                                description: result.error,
                                tone: "error",
                              },
                        )
                      }}
                    >
                      Salvar
                    </Button>
                  </>
                ) : (
                  <Badge
                    tone={membership.role === "atendente" ? "neutral" : "brand"}
                  >
                    {ROLE_LABELS[membership.role]}
                  </Badge>
                )}
              </div>
            </li>
          )
        })}
      </ul>
      {!isDemo && canInvite ? (
        <div className="border-t border-stone-100 px-5 py-4">
          <p className="text-sm font-medium text-stone-900">Convidar pessoa</p>
          <p className="mt-1 text-xs text-stone-500">
            O link é válido por 72 horas e só pode ser aceito pelo e-mail
            informado.
          </p>
          <form
            onSubmit={createInvitation}
            className="mt-3 flex flex-col gap-2 sm:flex-row"
          >
            <Input
              value={inviteEmail}
              onChange={(event) => setInviteEmail(event.target.value)}
              type="email"
              placeholder="email@exemplo.com"
              required
              aria-label="E-mail do convite"
            />
            <Select
              value={inviteRole}
              onChange={(event) =>
                setInviteRole(event.target.value as "manager" | "attendant")
              }
              aria-label="Papel do convite"
            >
              <option value="attendant">Atendente</option>
              <option value="manager">Gerente</option>
            </Select>
            <Button type="submit" size="sm" disabled={inviteBusy}>
              {inviteBusy ? "Criando..." : "Criar convite"}
            </Button>
          </form>
          {inviteLink ? (
            <div className="mt-3 flex items-center gap-2 rounded-lg bg-stone-50 p-2">
              <Input value={inviteLink} readOnly aria-label="Link do convite" />
              <IconButton
                label="Copiar link do convite"
                icon={Copy}
                onClick={() => void navigator.clipboard.writeText(inviteLink)}
              />
            </div>
          ) : null}
          {invitations.filter((item) => item.status === "pending").length ? (
            <ul className="mt-3 space-y-2">
              {invitations
                .filter((item) => item.status === "pending")
                .map((invitation) => (
                  <li
                    key={invitation.id}
                    className="flex items-center gap-2 text-xs text-stone-600"
                  >
                    <span className="min-w-0 flex-1 truncate">
                      {invitation.email}
                    </span>
                    <span>
                      {invitation.role === "manager" ? "Gerente" : "Atendente"}
                    </span>
                    <IconButton
                      label="Cancelar convite"
                      icon={X}
                      onClick={async () => {
                        try {
                          await cancelRemoteMemberInvitation(invitation.id)
                          setInvitations(
                            await loadRemoteMemberInvitations(company.id),
                          )
                          notify({ title: "Convite cancelado" })
                        } catch (error) {
                          notify({
                            title: "Não foi possível cancelar",
                            description:
                              error instanceof Error
                                ? error.message
                                : "Tente novamente.",
                            tone: "error",
                          })
                        }
                      }}
                    />
                  </li>
                ))}
            </ul>
          ) : null}
        </div>
      ) : null}
      <div className="border-t border-stone-100 px-5 py-4">
        <Notice>
          {isDemo
            ? "Esta equipe é fictícia. A demonstração sempre abre com o perfil da responsável pela empresa."
            : "Convites são validados no servidor. O envio automático de e-mail depende de SMTP ou de uma função de entrega configurada no ambiente."}
        </Notice>
        <dl className="mt-3 grid gap-2 text-xs text-stone-600 sm:grid-cols-3">
          <div>
            <dt className="font-medium text-stone-800">Responsável</dt>
            <dd>Tudo, inclusive empresa e unidades.</dd>
          </div>
          <div>
            <dt className="font-medium text-stone-800">Gerente</dt>
            <dd>Pedidos, cancelamentos e produtos.</dd>
          </div>
          <div>
            <dt className="font-medium text-stone-800">Atendente</dt>
            <dd>Registra e atualiza pedidos.</dd>
          </div>
        </dl>
      </div>
    </Card>
  )
}

function DataSection() {
  const {
    isDemo,
    legacyPresent,
    exportActiveData,
    downloadLegacyData,
    resetDemo,
  } = useWorkspace()
  const { notify } = useToast()
  const [confirmReset, setConfirmReset] = useState(false)

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader
          title="Dados locais"
          description="Informações sobre o armazenamento desta versão."
        />
        <div className="border-t border-stone-100 px-5 py-4">
          <p className="text-sm leading-relaxed text-stone-600">
            {isDemo
              ? "Os dados da demonstração ficam salvos neste navegador e permanecem separados da empresa real."
              : "Os dados desta empresa são carregados do Supabase e podem ser exportados a qualquer momento."}
          </p>
        </div>
      </Card>

      <Card>
        <CardHeader
          title={isDemo ? "Dados da demonstração" : "Cópia de segurança"}
          description={
            isDemo
              ? "A demonstração fica separada da sua empresa."
              : "Guarde um arquivo com todos os dados da sua empresa salvos neste navegador."
          }
        />
        <div className="flex flex-wrap gap-2 border-t border-stone-100 px-5 py-4">
          <Button icon={Download} onClick={exportActiveData}>
            {isDemo ? "Baixar dados da demonstração" : "Baixar cópia dos dados"}
          </Button>
          {isDemo ? (
            <Button icon={RotateCcw} onClick={() => setConfirmReset(true)}>
              Restaurar demonstração
            </Button>
          ) : null}
          {legacyPresent ? (
            <Button
              variant="ghost"
              icon={Download}
              onClick={downloadLegacyData}
            >
              Baixar dados da versão anterior
            </Button>
          ) : null}
        </div>
      </Card>

      <ConfirmDialog
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        title="Restaurar a demonstração?"
        description="Os pedidos e produtos da demonstração voltam ao estado original. Somente a demonstração é afetada: os dados da sua empresa não são alterados."
        confirmLabel="Restaurar demonstração"
        onConfirm={() => {
          setConfirmReset(false)
          const result = resetDemo()
          notify(
            result.ok
              ? { title: "Demonstração restaurada" }
              : {
                  title: "Não foi possível restaurar",
                  description: result.error,
                  tone: "error",
                },
          )
        }}
      />
    </div>
  )
}

export function SettingsPage() {
  const [section, setSection] = useState<Section>("empresa")
  return (
    <div className="animate-rise-in">
      <PageHeader title="Configurações" />
      <div
        role="tablist"
        aria-label="Seções"
        className="-mx-1 mb-4 flex gap-1 overflow-x-auto px-1 pb-0.5"
      >
        {SECTIONS.map((item) => (
          <button
            key={item.value}
            type="button"
            role="tab"
            aria-selected={section === item.value}
            onClick={() => setSection(item.value)}
            className={cn(
              "h-9 shrink-0 rounded-lg px-3 text-sm font-medium transition-colors",
              section === item.value
                ? "bg-stone-900 text-white"
                : "text-stone-600 hover:bg-stone-100 hover:text-stone-900",
            )}
          >
            {item.label}
          </button>
        ))}
      </div>
      <div className="max-w-3xl">
        {section === "empresa" ? <CompanySection /> : null}
        {section === "unidades" ? <UnitsSection /> : null}
        {section === "equipe" ? <TeamSection /> : null}
        {section === "dados" ? <DataSection /> : null}
      </div>
    </div>
  )
}

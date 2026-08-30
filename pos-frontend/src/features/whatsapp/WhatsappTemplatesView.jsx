import { useState, useEffect, useCallback } from 'react'
import { MessageCircle, Send, Plus, Pencil, Trash2, Clock, ChevronDown, ChevronUp } from 'lucide-react'

import InputField from '../../components/ui/InputField'

export default function WhatsappTemplatesView({ t, locale, apiRequest, formatCurrency }) {
  const [tab, setTab] = useState('templates')
  const [templates, setTemplates] = useState([])
  const [history, setHistory] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  // Form
  const [name, setName] = useState('')
  const [body, setBody] = useState('')
  const [variablesStr, setVariablesStr] = useState('')
  const [editingId, setEditingId] = useState(null)

  // Picker
  const [pickerOpen, setPickerOpen] = useState(false)
  const [selectedTemplate, setSelectedTemplate] = useState(null)

  const loadTemplates = useCallback(async () => {
    setLoading(true); setError(null)
    try {
      const data = await apiRequest('/whatsapp/templates')
      setTemplates(Array.isArray(data) ? data : [])
    } catch (e) { setError(e.message) }
    finally { setLoading(false) }
  }, [apiRequest])

  const loadHistory = useCallback(async () => {
    setLoading(true); setError(null)
    try {
      const data = await apiRequest('/whatsapp/logs')
      setHistory(Array.isArray(data) ? data : [])
    } catch (e) { setError(e.message) }
    finally { setLoading(false) }
  }, [apiRequest])

  useEffect(() => {
    if (tab === 'templates') loadTemplates()
    else loadHistory()
  }, [tab, loadTemplates, loadHistory])

  const resetForm = () => {
    setName(''); setBody(''); setVariablesStr(''); setEditingId(null)
  }

  const handleCreate = async (e) => {
    e.preventDefault()
    setError(null)
    try {
      const vars = variablesStr.trim() ? variablesStr.split(',').map(v => v.trim()).filter(Boolean) : []
      await apiRequest('/whatsapp/templates', {
        method: 'POST',
        body: JSON.stringify({ name, body, variables: vars }),
      })
      resetForm()
      await loadTemplates()
    } catch (e) { setError(e.message) }
  }

  const handleUpdate = async (e) => {
    e.preventDefault()
    setError(null)
    try {
      const vars = variablesStr.trim() ? variablesStr.split(',').map(v => v.trim()).filter(Boolean) : []
      await apiRequest(`/whatsapp/templates/${editingId}`, {
        method: 'PUT',
        body: JSON.stringify({ name, body, variables: vars }),
      })
      resetForm()
      await loadTemplates()
    } catch (e) { setError(e.message) }
  }

  const handleDelete = async (id) => {
    if (!window.confirm(t('actions.delete'))) return
    try {
      await apiRequest(`/whatsapp/templates/${id}`, { method: 'DELETE' })
      await loadTemplates()
    } catch (e) { setError(e.message) }
  }

  const handleEdit = (tmpl) => {
    setEditingId(tmpl.id)
    setName(tmpl.name); setBody(tmpl.body)
    setVariablesStr((tmpl.variables || []).join(', '))
    setPickerOpen(false)
  }

  const handleSend = (tmpl) => {
    setSelectedTemplate(tmpl)
    setPickerOpen(false)
  }

  const statusColor = (s) => s === 'sent' ? 'bg-emerald-100 text-emerald-800' : s === 'failed' ? 'bg-red-100 text-red-800' : 'bg-slate-100 text-slate-700'

  return (
    <div className="rounded-3xl bg-white p-6 shadow space-y-5">
      <div className="flex items-center gap-3">
        <MessageCircle className="h-6 w-6 text-brand-600" />
        <div>
          <h3 className="text-lg font-semibold">{t('whatsappTemplates.title')}</h3>
          <p className="text-sm text-slate-500">{t('whatsappTemplates.subtitle')}</p>
        </div>
      </div>

      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => { setTab('templates'); resetForm() }}
          className={`rounded-2xl px-4 py-2 text-sm font-semibold ${tab === 'templates' ? 'bg-brand-600 text-white' : 'border border-slate-200'}`}
        >
          {t('whatsappTemplates.templates')}
        </button>
        <button
          type="button"
          onClick={() => { setTab('history'); resetForm() }}
          className={`rounded-2xl px-4 py-2 text-sm font-semibold ${tab === 'history' ? 'bg-brand-600 text-white' : 'border border-slate-200'}`}
        >
          {t('whatsappTemplates.history')}
        </button>
      </div>

      {error && <div className="rounded-xl bg-red-50 px-4 py-2 text-sm text-red-700">{error}</div>}

      {tab === 'templates' && (
        <>
          <form onSubmit={editingId ? handleUpdate : handleCreate} className="space-y-4 rounded-2xl border border-slate-200 p-4 bg-slate-50">
            <h4 className="font-semibold">{editingId ? t('actions.edit') : t('whatsappTemplates.newTemplate')}</h4>
            <InputField name="name" label={t('whatsappTemplates.name')} value={name} onChange={(e) => setName(e.target.value)} required placeholder={t('whatsappTemplates.namePlaceholder')} />
            <InputField name="body" label={t('whatsappTemplates.body')} value={body} onChange={(e) => setBody(e.target.value)} required placeholder={t('whatsappTemplates.bodyPlaceholder')} />
            <InputField name="variables" label={t('whatsappTemplates.variables')} value={variablesStr} onChange={(e) => setVariablesStr(e.target.value)} placeholder={t('whatsappTemplates.variablesPlaceholder')} />
            <div className="flex gap-2">
              <button type="submit" className="rounded-2xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white">{t('actions.save')}</button>
              {editingId && <button type="button" onClick={resetForm} className="rounded-2xl border border-slate-200 px-4 py-2 text-sm">{t('actions.cancel')}</button>}
            </div>
          </form>

          <div className="space-y-3">
            {loading && !templates.length && <p className="text-sm text-slate-500">{t('whatsappTemplates.loading')}</p>}
            {!loading && !templates.length && <p className="text-sm text-slate-400">{t('whatsappTemplates.empty')}</p>}
            {templates.map((tmpl) => (
              <div key={tmpl.id} className="rounded-2xl border border-slate-200 p-4 space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-semibold">{tmpl.name}</div>
                    <div className="text-sm text-slate-600 whitespace-pre-wrap">{tmpl.body}</div>
                    {tmpl.variables && tmpl.variables.length > 0 && (
                      <div className="text-xs text-slate-400 mt-1">{t('whatsappTemplates.variables')}: {tmpl.variables.join(', ')}</div>
                    )}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button type="button" onClick={() => handleSend(tmpl)} title={t('whatsappTemplates.testSend')} className="rounded-lg bg-emerald-600 p-2 text-white hover:bg-emerald-700">
                      <Send className="h-4 w-4" />
                    </button>
                    <button type="button" onClick={() => handleEdit(tmpl)} title={t('actions.edit')} className="rounded-lg bg-slate-200 p-2 hover:bg-slate-300">
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button type="button" onClick={() => handleDelete(tmpl.id)} title={t('actions.delete')} className="rounded-lg bg-red-100 p-2 text-red-600 hover:bg-red-200">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {tab === 'history' && (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200">
                <th className="text-left py-2 text-slate-500">{t('fields.phone')}</th>
                <th className="text-left py-2 text-slate-500">{t('whatsappTemplates.template')}</th>
                <th className="text-left py-2 text-slate-500">{t('labels.status')}</th>
                <th className="text-left py-2 text-slate-500">{t('labels.date')}</th>
              </tr>
            </thead>
            <tbody>
              {history.map((row) => (
                <tr key={row.id} className="border-b border-slate-100">
                  <td className="py-2">{row.phone}</td>
                  <td className="py-2">{row.template_name || '--'}</td>
                  <td className="py-2"><span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${statusColor(row.status)}`}>{row.status}</span></td>
                  <td className="py-2 text-slate-500">{new Date(row.created_at).toLocaleString(locale)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!loading && !history.length && <p className="text-sm text-slate-400">{t('whatsappTemplates.empty')}</p>}
        </div>
      )}

      {pickerOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="rounded-2xl bg-white p-6 shadow-xl max-w-md w-full space-y-4">
            <h4 className="font-semibold">{t('whatsappTemplates.selectTemplate')}</h4>
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {templates.map((tmpl) => (
                <button
                  key={tmpl.id}
                  type="button"
                  onClick={() => handleSend(tmpl)}
                  className="w-full rounded-xl border border-slate-200 p-3 text-left hover:bg-brand-50"
                >
                  <div className="font-semibold">{tmpl.name}</div>
                  <div className="text-xs text-slate-500 truncate">{tmpl.body}</div>
                </button>
              ))}
            </div>
            <button type="button" onClick={() => setPickerOpen(false)} className="w-full rounded-2xl border border-slate-200 px-4 py-2 text-sm">{t('actions.cancel')}</button>
          </div>
        </div>
      )}
    </div>
  )
}
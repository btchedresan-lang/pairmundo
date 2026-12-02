import { useCallback, useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { Text } from '../../components/Text';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { api, getBase } from '../../api';
import { useAuth } from '../../auth';
import { cname, country, CRIT_HINT, CRIT_LABEL, factorScore, fmtDate, statusLabel, statusTone } from '../../data';
import { tr } from '../../i18n';
import { Alert, Button, Card, Chip, ComplianceBox, Field, Loading, Screen, StarInput, Stars, T } from '../../components/ui';
import { C, useTheme } from '../../theme';
import { ReferButton } from '../../components/Visa';

const NEXT = { confirmed: ['active'], active: ['completed'] };

export default function Placement() {
  const { id } = useLocalSearchParams();
  const { me } = useAuth();
  const t = useTheme();
  const [p, setP] = useState(null);
  const [error, setError] = useState(null);
  const [review, setReview] = useState({ criteria: {}, comment: '' });
  const load = useCallback(() => api(`/placements/${id}`).then(setP).catch((e) => setError(e.message)), [id]);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  const act = async (fn) => { try { setError(null); const r = await fn(); if (r?.id) setP(r); else await load(); } catch (e) { setError(e.message); } };

  if (!p) return error ? <Screen><Alert level="error" text={error} /></Screen> : <Loading />;
  const isAp = me.user.id === p.aupair_id;
  const other = isAp ? p.family : p.aupair;
  const myConfirmed = isAp ? p.aupair_confirmed : p.family_confirmed;
  const done = p.tasks.filter((x) => x.done).length;
  const rated = (p.review_criteria || []).map((c) => review.criteria[c]).filter(Boolean);
  return (
    <Screen>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <T h2 style={{ flex: 1 }}>{tr('{aupair} with {family}', { aupair: p.aupair.name, family: p.family.name })}</T><Chip label={statusLabel(p.status)} tone={statusTone(p.status)} />
      </View>
      {error ? <Alert level="error" text={error} /> : null}
      {/* Confirmed, but contact details wait for the agency's placement fee (server: placements.fee_hold). */}
      {p.contacts_locked ? <Alert level="info" text={`🔒 ${tr("Your placement is confirmed. Contact details unlock in a moment, as soon as the agency has finished its part. We'll let you both know.")}`} /> : null}
      <Card>
        {[[tr('Country'), cname(p.country)], [tr('Visa route'), p.program?.visa || tr('Check local rules')], [tr('Dates'), `${fmtDate(p.start_date)} – ${fmtDate(p.end_date)}`],
          [tr('Hours / week'), p.weekly_hours], [tr('Pocket money'), tr('{amount} / month', { amount: `${p.pocket_money} ${p.program?.currency || ''}`.trim() })],
          [tr('Confirmed'), `${p.aupair_confirmed ? '✓' : '○'} ${tr('au pair')} · ${p.family_confirmed ? '✓' : '○'} ${tr('family')}`]].map(([k, v]) => (
          <View key={k} style={{ flexDirection: 'row', gap: 10 }}><T small muted style={{ width: 100 }}>{k}</T><T small style={{ flex: 1 }}>{String(v)}</T></View>
        ))}
        {p.program ? <Pressable onPress={() => router.push(`/programs/${p.program.code}`)}><T small style={{ color: C.primary }}>{tr('Open the {name} program guide', { name: country(p.program.code) })} →</T></Pressable> : null}
        {/* Only the family gets p.rematch: whether their Rematch Guarantee covers this placement. */}
        {p.rematch?.claimed ? <T small muted>🔁 {tr('Your Rematch Guarantee gave you free days of the Family Pass to find your next au pair.')}</T>
          : p.rematch && ['proposed', 'confirmed', 'active'].includes(p.status) ? (p.rematch.covered ? <T small muted>🔁 {tr('Your Rematch Guarantee covers this placement.')}</T>
            : <Pressable onPress={() => router.push('/family-pass')}><T small style={{ color: C.primary }}>🔁 {tr('Add the Rematch Guarantee')} {tr('in case your au pair leaves early.')}</T></Pressable>) : null}
      </Card>
      <View style={{ gap: 8 }}>
        {p.status === 'proposed' && !myConfirmed ? <Button title={tr('Confirm placement')} onPress={() => act(() => api(`/placements/${id}/confirm`, { method: 'POST' }))} /> : null}
        {(NEXT[p.status] || []).map((s) => <Button key={s} kind="secondary" title={s === 'active' ? tr('Mark as active') : tr('Mark as completed')} onPress={() => act(() => api(`/placements/${id}/status`, { method: 'POST', body: { status: s } }))} />)}
        {['proposed', 'confirmed', 'active'].includes(p.status) ? <Button kind="ghost" small title={tr('Cancel placement')} onPress={() => act(() => api(`/placements/${id}/status`, { method: 'POST', body: { status: 'cancelled' } }))} /> : null}
      </View>
      {p.agreement ? (
        <Card>
          <T bold>{tr('Au pair agreement')}</T>
          <T small muted>{tr('PairMundo wrote it from your placement and the country rules. Read it, change what you need and sign it together.')}</T>
          <T small>{p.agreement.aupair_signed_at ? '✓' : '○'} {tr('au pair')} · {p.agreement.family_signed_at ? '✓' : '○'} {tr('family')}</T>
          <Button small kind={p.agreement.aupair_signed_at && p.agreement.family_signed_at ? 'ghost' : 'primary'} title={tr('Open the agreement')} onPress={() => router.push(`/agreement/${id}`)} />
        </Card>
      ) : null}
      {p.documents ? (
        <Card>
          <T bold>{tr('Visa documents')}</T>
          <T small muted>{tr('What the host family hands in for the visa, with an invitation letter PairMundo writes for you.')}</T>
          <T small>{tr('{done} of {total} ready', { done: p.documents.done, total: p.documents.total })}</T>
          <Button small kind={p.documents.done === p.documents.total ? 'ghost' : 'secondary'} title={tr('Open the visa documents')} onPress={() => router.push(`/documents/${id}`)} />
        </Card>
      ) : null}
      <Card><T bold>{tr('Program check')}</T><ComplianceBox compliance={p.compliance} /></Card>
      <Card>
        <T bold>{tr('Checklist · {done} of {total} done', { done, total: p.tasks.length })}</T>
        {p.tasks.map((task) => (
          <Pressable key={task.id} onPress={() => act(async () => { await api(`/placements/${id}/tasks/${task.id}`, { method: 'PATCH', body: { done: !task.done } }); })}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, borderTopWidth: 1, borderColor: t.line }}>
            <View style={{ width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: task.done ? C.like : t.line, backgroundColor: task.done ? C.like : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
              {task.done ? <Text style={{ color: '#fff', fontWeight: '900' }}>✓</Text> : null}
            </View>
            <View style={{ flex: 1 }}>
              <T style={task.done ? { textDecorationLine: 'line-through', color: t.muted } : null}>{tr(task.title)}</T>
              <T small muted>{task.owner === 'both' ? tr('Both') : task.owner === 'aupair' ? tr('Au pair') : tr('Family')} · {fmtDate(task.due_date)}</T>
              {task.link ? <Pressable onPress={() => Linking.openURL(task.link)} hitSlop={6}><T small style={{ color: C.primary }}>{tr('Official site')} ↗</T></Pressable> : null}
              {(task.offers || []).map((o) => (o.referral ? <ReferButton key={o.id} agency={o} placementId={p.id} /> : (
                <Pressable key={o.id} onPress={() => Linking.openURL(`${getBase()}/api/partner-offers/${o.id}/go`)} hitSlop={6}>
                  <T small style={{ color: C.primary }}>{tr('Partner offer')}: {o.name} ↗</T>
                  {o.blurb ? <T small muted>{o.blurb}</T> : null}
                </Pressable>
              )))}
              {task.offers?.some((o) => !o.referral) ? <T small muted>{tr('We may earn a fee if you buy through a partner link.')}</T> : null}
            </View>
          </Pressable>
        ))}
      </Card>
      {p.can_review ? (
        <Card>
          <T bold>{tr('Review {name}', { name: other.name })}</T>
          <T small muted>{tr('Your review stays hidden until {name} reviews you too, or 14 days after the placement ends.', { name: other.name })}</T>
          <T small>{tr('Rate each part of the stay. Your overall score is the average.')}</T>
          {p.review_criteria.map((c) => (
            <View key={c} style={{ gap: 2 }}>
              <T small bold>{CRIT_LABEL[c] ? tr(CRIT_LABEL[c]) : c}</T>
              {CRIT_HINT[c] ? <T small muted>{tr(CRIT_HINT[c])}</T> : null}
              <StarInput value={review.criteria[c]} onChange={(n) => setReview((r) => ({ ...r, criteria: { ...r.criteria, [c]: n } }))} />
            </View>
          ))}
          {rated.length ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <T small bold>{tr('Overall score')}</T><Stars value={factorScore(rated)} />
              <T small muted>{tr('{done} of {total} rated', { done: rated.length, total: p.review_criteria.length })}</T>
            </View>
          ) : null}
          <Field label={tr('Your experience')} multiline value={review.comment} onChangeText={(v) => setReview((r) => ({ ...r, comment: v }))} placeholder={tr('What went well? What should others know?')} />
          <Button title={tr('Submit review')} disabled={rated.length < p.review_criteria.length} onPress={() => act(() => api(`/placements/${id}/review`, { method: 'POST', body: review }))} />
        </Card>
      ) : p.my_review ? (
        <Card><T bold>{tr('Your review')}</T><Stars value={p.my_review.score ?? p.my_review.overall} />
          {Object.entries(p.my_review.criteria || {}).map(([k, v]) => <T key={k} small>{CRIT_LABEL[k] ? tr(CRIT_LABEL[k]) : k}: <T small bold>{v}</T></T>)}
          <T>{p.my_review.comment}</T></Card>
      ) : null}
    </Screen>
  );
}

{{- define "comu.name" -}}
{{- default .Chart.Name .Values.nameOverride | trunc 63 | trimSuffix "-" }}
{{- end }}

{{- define "comu.fullname" -}}
{{- if .Values.fullnameOverride }}
{{- .Values.fullnameOverride | trunc 63 | trimSuffix "-" }}
{{- else if contains (include "comu.name" .) .Release.Name }}
{{- .Release.Name | trunc 63 | trimSuffix "-" }}
{{- else }}
{{- printf "%s-%s" .Release.Name (include "comu.name" .) | trunc 63 | trimSuffix "-" }}
{{- end }}
{{- end }}

{{- define "comu.redis.fullname" -}}
{{- printf "%s-redis" (include "comu.fullname" . | trunc 57 | trimSuffix "-") }}
{{- end }}

{{- define "comu.labels" -}}
helm.sh/chart: {{ printf "%s-%s" .Chart.Name .Chart.Version | replace "+" "_" | trunc 63 | trimSuffix "-" }}
app.kubernetes.io/name: {{ include "comu.name" . }}
app.kubernetes.io/instance: {{ .Release.Name }}
app.kubernetes.io/version: {{ .Chart.AppVersion | quote }}
app.kubernetes.io/managed-by: {{ .Release.Service }}
{{- end }}

{{/* Pod を選ぶラベル。component は api か redis */}}
{{- define "comu.selectorLabels" -}}
app.kubernetes.io/name: {{ include "comu.name" .root }}
app.kubernetes.io/instance: {{ .root.Release.Name }}
app.kubernetes.io/component: {{ .component }}
{{- end }}

{{- define "comu.image" -}}
{{- printf "%s:%s" .Values.image.repository (default .Chart.AppVersion .Values.image.tag) }}
{{- end }}

{{- define "comu.secretName" -}}
{{- default (include "comu.fullname" .) .Values.secret.existingSecret }}
{{- end }}

{{/* 利用者から見た origin（末尾の / を落とす）。https だけ（カメラとマイクが https でしか使えない） */}}
{{- define "comu.publicOrigin" -}}
{{- $origin := required "publicOrigin が要る（例: https://comu.example.com）" .Values.publicOrigin | trimSuffix "/" }}
{{- if not (hasPrefix "https://" $origin) }}
{{- fail "publicOrigin は https:// で始める（カメラとマイクは https でしか使えない）" }}
{{- end }}
{{- $origin }}
{{- end }}

{{- define "comu.host" -}}
{{- default (urlParse (include "comu.publicOrigin" .)).host .Values.ingress.host }}
{{- end }}

{{- define "comu.redisUrl" -}}
{{- if .Values.redis.enabled }}
{{- printf "redis://%s:6379" (include "comu.redis.fullname" .) }}
{{- else }}
{{- required "redis.enabled が false の時は、redis.url が要る" .Values.redis.url }}
{{- end }}
{{- end }}

{{/* api と migration が使う環境変数 */}}
{{- define "comu.env" -}}
- name: DATABASE_URL
  valueFrom:
    secretKeyRef:
      name: {{ include "comu.secretName" . }}
      key: DATABASE_URL
{{- end }}

{{/* コンテナの権限。root では動かさず、ファイルは書かせない */}}
{{- define "comu.containerSecurityContext" -}}
allowPrivilegeEscalation: false
readOnlyRootFilesystem: true
capabilities:
  drop:
    - ALL
{{- end }}

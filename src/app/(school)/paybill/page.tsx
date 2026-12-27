"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { TextField, Tick } from "@/components/field";
import { FormCard } from "@/components/form-card";
import { PageTitle, Stale, Waiting } from "@/components/page-states";
import { TextLink } from "@/components/text-link";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { answer } from "@/lib/api/answer";
import { api } from "@/lib/api/client";
import type { paths } from "@/lib/api/schema";
import { atTime } from "@/lib/dates";

type Settings = paths["/mpesa/settings"]["get"]["responses"][200]["content"]["application/json"];

const SETTINGS = ["mpesa-settings"];

export default function Paybill() {
  const settings = useQuery({
    queryKey: SETTINGS,
    queryFn: () => answer(api.GET("/mpesa/settings")),
    // Safaricom is asked after the settings are saved, and answers in its own time.
    refetchInterval: query => query.state.data?.urlRegistration === "pending" && 5_000,
  });
  const [open, setOpen] = useState(false);

  return (
    <>
      <Stale query={settings} />
      <div className="space-y-1">
        <PageTitle>M-Pesa number</PageTitle>
        <p className="max-w-prose text-muted-foreground">
          The paybill or till parents pay fees to. It is the school’s own: the money goes straight to it, and this
          system is only told of each payment.
        </p>
      </div>
      {!settings.data
        ? <Waiting query={settings} />
        : (
            <>
              <Now settings={settings.data} />
              {open || !settings.data.shortcode
                ? <Change settings={settings.data} onDone={() => setOpen(false)} onCancel={settings.data.shortcode ? () => setOpen(false) : undefined} />
                : <Button variant="plain" onClick={() => setOpen(true)}>Change the number or its keys</Button>}
              <Addresses settings={settings.data} />
            </>
          )}
    </>
  );
}

function Now({ settings }: { settings: Settings }) {
  const { shortcode, urlRegistration, urlsRegisteredAt, urlRegistrationError } = settings;
  if (!shortcode)
    return <p>No number is set up yet, so M-Pesa payments cannot arrive here by themselves.</p>;

  return (
    <div className="space-y-3">
      <p className="text-xl">
        {"Payments go to "}
        <strong>{shortcode}</strong>
      </p>
      {urlRegistration === "registered" && (
        <Alert variant="done">
          {`Safaricom agreed to send its payments here${urlsRegisteredAt ? ` on ${atTime(urlsRegisteredAt)}` : ""}. To see that they arrive, pay a small amount to the number and look for it on `}
          <TextLink href="/mpesa">the M-Pesa page</TextLink>
          .
        </Alert>
      )}
      {urlRegistration === "pending" && <Alert role="status">Safaricom is being asked to send its payments here. This page shows the answer when it comes.</Alert>}
      {urlRegistration === "not_registered" && (
        <Alert variant="problem">Safaricom has not been asked to send payments here yet, so none arrive by themselves. Save the number again with the box ticked.</Alert>
      )}
      {urlRegistration === "failed" && (
        <Alert variant="problem">
          <p>Safaricom refused to send payments here. Check the number and both keys, then save them again.</p>
          {urlRegistrationError && <p className="mt-1">{`Safaricom said: ${urlRegistrationError}`}</p>}
        </Alert>
      )}
    </div>
  );
}

function Change({ settings, onDone, onCancel }: { settings: Settings; onDone: () => void; onCancel?: () => void }) {
  const client = useQueryClient();
  const [shortcode, setShortcode] = useState(settings.shortcode ?? "");
  const [consumerKey, setKey] = useState("");
  const [consumerSecret, setSecret] = useState("");
  const [registerUrls, setRegister] = useState(true);

  const save = useMutation({
    mutationFn: () => answer(api.PUT("/mpesa/settings", {
      body: { shortcode: shortcode.trim(), consumerKey: consumerKey.trim(), consumerSecret: consumerSecret.trim(), registerUrls },
    })),
    onSuccess: (saved) => {
      client.setQueryData(SETTINGS, saved);
      onDone();
    },
    onSettled: () => client.invalidateQueries({ queryKey: SETTINGS }),
  });

  const shortcodeProblem = /^\d{5,10}$/.test(shortcode.trim()) ? null : "Type the paybill or till number: five to ten digits.";
  const keyProblem = consumerKey.trim() ? null : "Paste the consumer key.";
  const secretProblem = consumerSecret.trim() ? null : "Paste the consumer secret.";

  return (
    <FormCard
      title={settings.shortcode ? "Change the M-Pesa number" : "Set the M-Pesa number up"}
      action="Save"
      pending={save.isPending}
      ready={!shortcodeProblem && !keyProblem && !secretProblem}
      error={save.error}
      onSubmit={() => save.mutate()}
      onCancel={onCancel}
    >
      {tried => (
        <>
          <p>
            The two keys come from the school’s own app on Safaricom’s Daraja site. They are locked away once saved, and
            no page can show them again.
          </p>
          <TextField label="Paybill or till number" inputMode="numeric" autoComplete="off" value={shortcode} onChange={e => setShortcode(e.target.value)} problem={tried && shortcodeProblem} />
          <TextField label="Consumer key" autoComplete="off" spellCheck={false} maxLength={200} value={consumerKey} onChange={e => setKey(e.target.value)} problem={tried && keyProblem} />
          <TextField label="Consumer secret" type="password" autoComplete="off" maxLength={200} value={consumerSecret} onChange={e => setSecret(e.target.value)} problem={tried && secretProblem} />
          <Tick label="Ask Safaricom to send this number’s payments here" checked={registerUrls} onChange={e => setRegister(e.target.checked)} />
        </>
      )}
    </FormCard>
  );
}

/** For a school whose Safaricom contact sets the addresses by hand. */
function Addresses({ settings: { confirmationUrl, validationUrl } }: { settings: Settings }) {
  if (!confirmationUrl)
    return null;
  return (
    <details className="max-w-3xl">
      <summary className="font-semibold text-primary">The addresses Safaricom sends payments to</summary>
      <div className="mt-3 space-y-3">
        <p>
          Only Safaricom needs these. Anybody who has them could report payments that were never made, so do not send
          them to anyone else.
        </p>
        <dl className="space-y-3">
          <div>
            <dt className="font-semibold">Confirmation</dt>
            <dd className="break-all">{confirmationUrl}</dd>
          </div>
          <div>
            <dt className="font-semibold">Validation</dt>
            <dd className="break-all">{validationUrl}</dd>
          </div>
        </dl>
      </div>
    </details>
  );
}

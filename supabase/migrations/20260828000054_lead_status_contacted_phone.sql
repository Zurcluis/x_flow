-- Migration 000054: Adiciona estado 'contacted_phone' (Contactada por telefone) em leads e website_leads.

ALTER TABLE leads DROP CONSTRAINT IF EXISTS leads_status_check;
ALTER TABLE leads
    ADD CONSTRAINT leads_status_check
    CHECK (
        status IN (
            'new',
            'contacted',
            'contacted_phone',
            'qualified',
            'quoted',
            'won',
            'lost',
            'spam',
            'duplicate'
        )
    );

DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name = 'website_leads'
    ) THEN
        ALTER TABLE website_leads DROP CONSTRAINT IF EXISTS website_leads_status_check;
        ALTER TABLE website_leads
            ADD CONSTRAINT website_leads_status_check
            CHECK (
                status IN (
                    'new',
                    'contacted',
                    'contacted_phone',
                    'qualified',
                    'quoted',
                    'won',
                    'lost',
                    'spam',
                    'duplicate'
                )
            );
    END IF;
END $$;

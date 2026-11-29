begin;

alter table public.sales_visit_logs
  add column if not exists loose_order_kg numeric;

alter table public.sales_visit_logs
  drop constraint if exists sales_visit_logs_structured_form,
  add constraint sales_visit_logs_structured_form check (
    (visit_type is null and loose_order_kg is null) or (
      visit_type is not null
      and visit_type in ('New outlet', 'Follow-up', 'Existing customer')
      and outlet_id is not null
      and first_outlet_visit is not null
      and (not first_outlet_visit or outlet_id = id)
      and (photo_path is null or first_outlet_visit or requirement is not null or quote_shared is not null)
      and coalesce(char_length(btrim(owner_contact)), 0) between 1 and 120
      and (mobile is null or mobile ~ '^[0-9]{10}$')
      and coalesce(shop_category, '') in ('Kirana store', 'General store', 'Supermarket', 'Dry fruit shop', 'Wholesaler', 'Distributor', 'Other')
      and coalesce(char_length(btrim(market_locality)), 0) between 1 and 180
      and coalesce(char_length(btrim(town_city)), 0) between 1 and 120
      and coalesce(char_length(btrim(district)), 0) between 1 and 120
      and (
        (gps_lat is null and gps_lng is null and gps_accuracy_m is null)
        or (
          gps_lat is not null and gps_lat between -90 and 90
          and gps_lng is not null and gps_lng between -180 and 180
          and gps_accuracy_m is not null and gps_accuracy_m >= 0 and gps_accuracy_m < 'Infinity'::double precision
        )
      )
      and coalesce(selling_makhana, '') in ('Branded', 'Loose', 'Both', 'Not selling')
      and (monthly_makhana_sales is null or monthly_makhana_sales in ('Below 5 kg', '5–10 kg', '10–25 kg', '25–50 kg', 'Above 50 kg', 'Not known'))
      and coalesce(visit_outcome, '') in ('Order received', 'Interested', 'Sample requested', 'Sample provided', 'Not interested', 'Owner unavailable', 'Shop closed')
      and interested_packet_sizes is not null
      and array_position(interested_packet_sizes, null) is null
      and interested_packet_sizes <@ array['100 g', '200 g', '250 g', 'Loose raw makhana', 'Not decided']
      and (not ('Not decided' = any(interested_packet_sizes)) or cardinality(interested_packet_sizes) = 1)
      and (
        case when visit_outcome in ('Order received', 'Interested', 'Sample requested', 'Sample provided')
          then cardinality(interested_packet_sizes) between 1 and 4
          else cardinality(interested_packet_sizes) = 0
        end
      )
      and (
        case when 'Loose raw makhana' = any(interested_packet_sizes)
          then loose_order_kg is not null and loose_order_kg > 0 and loose_order_kg < 'Infinity'::numeric
          else loose_order_kg is null
        end
      )
      and (
        case when visit_outcome in ('Interested', 'Sample requested', 'Sample provided', 'Not interested')
          then coalesce(no_order_reason, '') in (
            'Price too high', 'Low retailer margin', 'Existing supplier', 'Low demand', 'Credit required',
            'Quality concern', 'New brand', 'Existing stock available', 'Needs time', 'Other'
          )
          else no_order_reason is null
        end
      )
      and (
        case when visit_outcome in ('Interested', 'Sample requested', 'Sample provided', 'Owner unavailable', 'Shop closed')
          then follow_up_date is not null
          else follow_up_date is null
        end
      )
    )
  );

grant insert (loose_order_kg), update (loose_order_kg) on public.sales_visit_logs to authenticated;

notify pgrst, 'reload schema';

commit;

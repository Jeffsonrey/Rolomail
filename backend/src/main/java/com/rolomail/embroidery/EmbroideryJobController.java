package com.rolomail.embroidery;

import com.rolomail.embroidery.EmbroideryJobRepository.Details;
import com.rolomail.embroidery.EmbroideryJobRepository.Job;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.security.Principal;
import java.util.List;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

@RestController
class EmbroideryJobController {
    private final EmbroideryJobRepository jobs;
    private final JobStatusService statuses;

    EmbroideryJobController(EmbroideryJobRepository jobs, JobStatusService statuses) {
        this.jobs = jobs;
        this.statuses = statuses;
    }

    record Change(@NotNull JobStatus status, @Size(max = 300) @Pattern(regexp = "[^\\x00]*") String note) {}

    @PatchMapping("/api/embroidery/jobs/{id}/status")
    @PreAuthorize("hasRole('EMBROIDERY_EMPLOYEE')")
    public Details change(@PathVariable long id, @Valid @RequestBody Change change, Principal actor) {
        return statuses.change(id, change.status(), change.note(), actor.getName());
    }

    @GetMapping("/api/embroidery/jobs")
    @PreAuthorize("hasAnyRole('EMBROIDERY_EMPLOYEE', 'SALES_REPRESENTATIVE')")
    public List<Job> list() {
        return jobs.list();
    }

    @GetMapping(value = "/api/embroidery/jobs/{id}/logo", produces = "application/octet-stream")
    @PreAuthorize("hasAnyRole('EMBROIDERY_EMPLOYEE', 'SALES_REPRESENTATIVE')")
    public byte[] download(@PathVariable long id) {
        return jobs.download(id);
    }

    @GetMapping("/api/embroidery/jobs/{id}")
    @PreAuthorize("hasAnyRole('EMBROIDERY_EMPLOYEE', 'SALES_REPRESENTATIVE')")
    public Details details(@PathVariable long id) {
        return jobs.details(id);
    }
}
